"""AU REVOIR official world server (world/).
  python world/serve.py           -> http://127.0.0.1:8200/   (opens the world)
  python world/serve.py 8210      -> another port
  python world/serve.py --lan     -> also reachable from a phone on the same Wi-Fi (prints the phone address)
Serves the whole 'au revoir' folder read-only (the garden loads the dog model and felt material from their folders),
with "/" sending the browser straight to /garden/. Nothing is written at the project's top level.
Refuses to start if the port is taken: it never stops or replaces another server."""
import http.server, socket, sys, os, functools

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
LAN = '--lan' in sys.argv
PORT = int(ARGS[0]) if ARGS else 8200
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json'}
    def do_GET(self):
        if self.path == '/' or self.path.startswith('/?'):
            q = self.path[1:]
            self.send_response(302); self.send_header('Location', '/world/' + q); self.end_headers(); return
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    with socket.socket() as s:
        if s.connect_ex(('127.0.0.1', PORT)) == 0:
            sys.exit(f'port {PORT} is in use: pick another (python world/serve.py <port>)')
    srv = http.server.ThreadingHTTPServer(('0.0.0.0' if LAN else '127.0.0.1', PORT), functools.partial(H, directory=ROOT))
    print(f'AU REVOIR world: http://127.0.0.1:{PORT}/', flush=True)
    if LAN:   # the PC's Wi-Fi address (no packet is sent: a UDP 'connect' only picks the outgoing interface)
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as u:
            try: u.connect(('10.255.255.255', 1)); ip = u.getsockname()[0]
            except OSError: ip = '<PC IP: ipconfig>'
        print(f'phone (same Wi-Fi): http://{ip}:{PORT}/', flush=True)
    srv.serve_forever()
