"""Run the house preview and album with a loopback llama.cpp server."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


PROMPT = (
    "사진 앨범 옆에 손으로 쓸 짧은 한국어 메모 한 줄을 써. 입력의 장소, 동행인, 활동만 담아. "
    "장소는 어디에서였는지, 동행인은 누구와 함께였는지 자연스러운 조사로 구분해. "
    "입력에 없는 사실을 보태지 말고 제목, 따옴표, 해설 없이 메모만 답해."
)
EXAMPLES = (
    ("강릉 가족 여행", "가족과 함께한 강릉 여행"),
    ("부산에서 엄마와 산책", "부산에서 엄마와 걸은 길"),
    ("제주 캠핑 여행", "제주에서의 캠핑 여행"),
    ("친구와 소풍", "친구와 함께한 소풍"),
)


class HousePreview(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def translate_path(self, path):
        requested = Path(super().translate_path(path))
        house = Path(self.directory)
        relative = requested.relative_to(house)
        if relative.as_posix() in {"sound/index.js", "sound/synth.js", "sound/sounds.json"} or relative.parent.as_posix() == "sound/files":
            return str(house.parent / relative)
        return str(requested)

    def send_bytes(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, status, payload):
        self.send_bytes(status, json.dumps(payload, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in ("/app", "/app/"):
            self.send_response(302)
            self.send_header("Location", "/" + ("?" + url.query if url.query else ""))
            self.end_headers()
            return
        if url.path == "/":
            self.path = "/preview.html"
        elif url.path == "/__local-album.json":
            if self.headers.get("Host") != self.server.public_host:
                self.send_error(403)
                return
            self.send_bytes(200, self.server.album, "application/json; charset=utf-8")
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/__album-note":
            self.send_error(404)
            return
        host = self.server.public_host
        if self.headers.get("Host") != host or self.headers.get("Origin") != f"http://{host}":
            self.send_error(403)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 2048 or self.headers.get_content_type() != "application/json":
                raise ValueError
            payload = json.loads(self.rfile.read(size))
            keywords = payload["keywords"].strip()
            if not 0 < len(keywords) <= 80:
                raise ValueError
        except (ValueError, KeyError, TypeError, AttributeError):
            self.send_json(400, {"error": "invalid_note_input"})
            return

        messages = [{"role": "system", "content": PROMPT}]
        for example, note in EXAMPLES:
            messages.extend(({"role": "user", "content": example}, {"role": "assistant", "content": note}))
        messages.append({"role": "user", "content": keywords})
        body = {"messages": messages, "temperature": 0, "max_tokens": 70}
        headers = {"Content-Type": "application/json"}
        if self.server.note_key:
            headers["Authorization"] = f"Bearer {self.server.note_key}"
        request = Request(self.server.note_url, json.dumps(body).encode(), headers)
        try:
            with urlopen(request, timeout=30) as response:
                reply = json.load(response)
            content = reply["choices"][0]["message"]["content"]
            lines = [line.strip() for line in content.splitlines() if line.strip()]
            if len(lines) != 1:
                raise ValueError
            text = lines[0].strip('"“”')
            if not 0 < len(text) <= 80 or "/" in text or "→" in text:
                raise ValueError
        except (URLError, TimeoutError, OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            self.send_json(502, {"error": "note_generation_unavailable"})
            return
        self.send_json(200, {"text": text})

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("album", type=Path, help="path to the private album JSON")
    parser.add_argument("--port", type=int, default=8246)
    parser.add_argument("--note-port", type=int, default=8247)
    parser.add_argument("--note-key-file", type=Path, help="the llama.cpp API key file, when enabled")
    args = parser.parse_args()
    house_directory = Path(__file__).resolve().parent
    with ThreadingHTTPServer(("127.0.0.1", args.port), partial(HousePreview, directory=house_directory)) as server:
        server.public_host = f"127.0.0.1:{args.port}"
        server.note_url = f"http://127.0.0.1:{args.note_port}/v1/chat/completions"
        server.note_key = args.note_key_file.read_text(encoding="ascii").strip() if args.note_key_file else ""
        server.album = args.album.read_bytes()
        print(f"http://{server.public_host}/", flush=True)
        server.serve_forever()
