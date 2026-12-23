"""Au revoir app - POST /api/look for world/serve.py: photos of the owner's dog -> coat look (colour / markings) by Claude.
Same request and answer as custom-look-experiment/serve.py (copied 2026-12-11; the experiment stays as it is).
Only active when the server's environment has ANTHROPIC_API_KEY and `pip install anthropic`; otherwise the route answers
503 at once and the page estimates the look in the browser (app/look/look.js). The key never reaches the browser."""
import json, os, re

MODEL = 'claude-opus-5-5'

BREEDS = ['milk', 'dachshund', 'corgi', 'pom', 'jindo', 'border-collie']
ANCHORS = ['head_top', 'forehead', 'left_eye_patch', 'right_eye_patch', 'left_ear', 'right_ear', 'muzzle',
           'withers', 'back_middle', 'rump', 'left_flank', 'right_flank', 'chest', 'belly', 'left_hip', 'right_hip',
           'tail_base', 'tail_tip', 'front_left_leg', 'front_right_leg', 'hind_left_leg', 'hind_right_leg']
REGIONS = ['chest', 'belly', 'socks', 'muzzle', 'brows', 'ears', 'saddle', 'tailTip']
HEX = {'type': 'string', 'description': 'colour as #rrggbb'}
NULLABLE_HEX = {'anyOf': [HEX, {'type': 'null'}]}
UNIT = {'type': 'number', 'description': '0..1'}

# JSON schema for structured output (every object closed, every field required)
SCHEMA = {
    'type': 'object', 'additionalProperties': False,
    'required': ['closest_breed', 'base', 'regions', 'socksHeight', 'saddleSize', 'muzzleSize', 'pattern', 'spots', 'summary_ko'],
    'properties': {
        'closest_breed': {'type': 'string', 'enum': BREEDS},
        'base': HEX,
        'regions': {'type': 'object', 'additionalProperties': False, 'required': REGIONS, 'properties': {k: NULLABLE_HEX for k in REGIONS}},
        'socksHeight': UNIT, 'saddleSize': UNIT, 'muzzleSize': UNIT,
        'pattern': {'type': 'object', 'additionalProperties': False, 'required': ['type', 'color', 'strength'],
                    'properties': {'type': {'type': 'string', 'enum': ['none', 'brindle']}, 'color': NULLABLE_HEX, 'strength': UNIT}},
        'spots': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['anchor', 'size', 'color'],
                  'properties': {'anchor': {'type': 'string', 'enum': ANCHORS}, 'size': {'type': 'string', 'enum': ['small', 'medium', 'large']}, 'color': HEX}}},
        'summary_ko': {'type': 'string'},
    },
}

SYSTEM = """You turn photos of one real dog into coat settings for a cute felt-toy version of that dog in a game.
Only colour and markings are set; the body shape comes from the closest of six base breeds.

Return:
- closest_breed: the base whose BODY SHAPE (size, leg length, coat length, ears) is nearest:
  milk = small curly toy poodle, dachshund = long low body, corgi = short legs + upright ears,
  pom = small very fluffy spitz, jindo = medium spitz with curled tail (also most Korean mixed dogs),
  border-collie = medium long-haired herding dog.
- base: the main coat colour as seen in soft daylight (ignore shadows, highlights and white balance casts).
- regions: a colour for each area that clearly DIFFERS from the base, else null:
  chest (throat / chest bib), belly, socks (lower legs / feet), muzzle, brows (tan dots above the eyes),
  ears, saddle (back + top of head + tail top, as on black-and-tan dogs), tailTip.
- socksHeight 0..1: how far up the legs the socks reach (0.15 = toes only, 0.5 = to the elbow / hock).
- saddleSize 0..1: how far the saddle reaches down the sides (only used when saddle is set).
- muzzleSize 0..1: how much of the face the muzzle colour covers (only used when muzzle is set).
- pattern: brindle (tiger stripes) or none, with the stripe colour and strength 0..1.
- spots: up to 8 large distinct patches that are NOT covered by the regions above (anchor = where on the body,
  left / right from the dog's own point of view), each with a size and colour. Leave empty for a plain coat.
- summary_ko: 1-2 short Korean sentences describing what you saw (colours and markings), plain words.

Keep it simple and faithful: a few clear markings are better than many small ones. Colours as #rrggbb."""

def analyse(images, breed):
    import anthropic   # imported here so the static server still runs without the SDK
    client = anthropic.Anthropic()
    content = []
    for d in images[:4]:
        m = re.match(r'data:(image/(?:jpeg|png|webp|gif));base64,(.+)$', d or '', re.S)
        if m: content.append({'type': 'image', 'source': {'type': 'base64', 'media_type': m.group(1), 'data': m.group(2)}})
    if not content: raise ValueError('no image')
    content.append({'type': 'text', 'text': f'These photos show one dog. The page currently shows the base breed "{breed}". Fill in the settings.'})
    resp = client.beta.messages.create(
        model=MODEL, max_tokens=16000, system=SYSTEM,
        messages=[{'role': 'user', 'content': content}],
        output_config={'effort': 'medium', 'format': {'type': 'json_schema', 'schema': SCHEMA}},
        betas=['server-side-fallback-2026-07-01'], fallbacks='default',   # a declined request is retried on a fallback model
    )
    if resp.stop_reason == 'refusal':
        raise RuntimeError('the model declined to read these photos')
    text = ''.join(b.text for b in resp.content if b.type == 'text')
    data = json.loads(text)
    hexok = lambda c: isinstance(c, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', c)
    look = {
        'base': data['base'] if hexok(data['base']) else None,
        'regions': {k: (v if hexok(v) else None) for k, v in data['regions'].items()},
        'socksHeight': min(1, max(0, data['socksHeight'])), 'saddleSize': min(1, max(0, data['saddleSize'])), 'muzzleSize': min(1, max(0, data['muzzleSize'])),
        'pattern': {'type': data['pattern']['type'], 'color': data['pattern']['color'] if hexok(data['pattern']['color']) else None, 'strength': min(1, max(0, data['pattern']['strength']))},
        'spots': [s for s in data['spots'] if hexok(s['color'])][:8],
    }
    return {'look': look, 'closest_breed': data['closest_breed'], 'summary': data['summary_ko'], 'model': resp.model,
            'usage': {'input_tokens': resp.usage.input_tokens, 'output_tokens': resp.usage.output_tokens}}

# ---- mode 'preset' (2026-12-12, app/look/read-dog.js): choose breed + one of its real coats + how deep its colours are ----
ROLES = ['main', 'white', 'tan', 'dark', 'patch', 'light']
PRESET_SYSTEM = """You look at photos of one real dog and choose how to show it in a game as a cute felt-toy dog.
The game has exactly six base dogs, and every owner's dog is treated as one of them:
  milk = toy / miniature poodle (curly coat; also maltese-like small curly white dogs),
  dachshund = long low body, short legs,
  corgi = Welsh corgi (short legs, big upright ears),
  pom = Pomeranian (tiny, very fluffy spitz),
  jindo = Korean Jindo / medium spitz-type with a curled tail (also most Korean medium mixed dogs),
  border-collie = border collie (medium herding dog, typically with white markings).
Step 1 - breed: the base dog the photos show (closest one if it is a mix).
Step 2 - coat: one coat preset OF THAT BREED from the catalogue (choice = "<breed>:<preset id>"). Each preset is a real
  coat type of that breed with its markings already in the right places; you only choose, you never invent patches.
  Judge colours as in soft daylight: ignore shadows, highlights, warm indoor light, clothes, collars, toys, people and
  tear stains. A plain one-colour dog photographed in mixed light is still one colour.
Step 3 - tones: for every colour role of the chosen preset, 0 = the light end of that colour range, 1 = the deep end
  (e.g. a pale cream poodle: main 0.1; a deep apricot: main 0.9). Use null for roles the preset does not have.
confidence: 0..1, how sure you are of breed AND coat together.
summary_ko: one short, plain Korean sentence on what you saw (breed and coat)."""

def preset_schema(catalogue):
    choices = [f"{b['breed']}:{p['id']}" for b in catalogue if b.get('breed') in BREEDS for p in b.get('presets', [])]
    if not choices: raise ValueError('empty catalogue')
    tone = {'anyOf': [{'type': 'number'}, {'type': 'null'}]}
    return choices, {
        'type': 'object', 'additionalProperties': False,
        'required': ['breed', 'choice', 'tones', 'confidence', 'summary_ko'],
        'properties': {
            'breed': {'type': 'string', 'enum': BREEDS},
            'choice': {'type': 'string', 'enum': choices},
            'tones': {'type': 'object', 'additionalProperties': False, 'required': ROLES, 'properties': {r: tone for r in ROLES}},
            'confidence': {'type': 'number'},
            'summary_ko': {'type': 'string'},
        },
    }

def analyse_preset(images, catalogue, breed=None):
    import anthropic
    client = anthropic.Anthropic()
    choices, schema = preset_schema(catalogue)
    content = []
    for d in images[:4]:
        m = re.match(r'data:(image/(?:jpeg|png|webp|gif));base64,(.+)$', d or '', re.S)
        if m: content.append({'type': 'image', 'source': {'type': 'base64', 'media_type': m.group(1), 'data': m.group(2)}})
    if not content: raise ValueError('no image')
    lines = []
    for b in catalogue:
        if b.get('breed') not in BREEDS: continue
        lines.append(f"{b['breed']}:")
        for p in b.get('presets', []): lines.append(f"  {b['breed']}:{p['id']} - {p.get('looks', '')} (tone roles: {', '.join(p.get('tones', []))})")
    ask = 'These photos show one dog. Coat catalogue:\n' + '\n'.join(lines)
    if breed in BREEDS: ask += f'\nThe owner already said the breed is "{breed}": use it and choose one of its coats.'
    content.append({'type': 'text', 'text': ask})
    resp = client.beta.messages.create(
        model=MODEL, max_tokens=16000, system=PRESET_SYSTEM,
        messages=[{'role': 'user', 'content': content}],
        output_config={'effort': 'low', 'format': {'type': 'json_schema', 'schema': schema}},
        betas=['server-side-fallback-2026-07-01'], fallbacks='default',
    )
    if resp.stop_reason == 'refusal': raise RuntimeError('the model declined to read these photos')
    data = json.loads(next(b.text for b in resp.content if b.type == 'text'))
    if data['choice'] not in choices: raise ValueError('choice outside the catalogue')
    b, pid = data['choice'].split(':', 1)
    tones = {r: min(1, max(0, v)) for r, v in (data.get('tones') or {}).items() if isinstance(v, (int, float))}
    return {'breed': b, 'preset': pid, 'tones': tones, 'confidence': min(1, max(0, float(data.get('confidence') or 0))),
            'summary': data.get('summary_ko') or '', 'model': resp.model,
            'usage': {'input_tokens': resp.usage.input_tokens, 'output_tokens': resp.usage.output_tokens}}

def available():
    if not os.environ.get('ANTHROPIC_API_KEY'): return 'no ANTHROPIC_API_KEY on the server'
    try: import anthropic  # noqa: F401
    except ModuleNotFoundError: return 'anthropic SDK missing: run  pip install anthropic'
    return None

def handle(raw):
    """raw request body -> (status code, answer dict)"""
    why = available()
    if why: return 503, {'error': why}
    try:
        req = json.loads(raw or b'{}')
        if req.get('mode') == 'preset':   # [read-dog] breed + breed-typical coat (app/look/read-dog.js)
            return 200, analyse_preset(req.get('images') or [], req.get('catalogue') or [], req.get('breed'))
        return 200, analyse(req.get('images') or [], req.get('breed') or 'jindo')
    except Exception as e:   # the page falls back to its own estimate; typed SDK errors are reported by name
        name = type(e).__name__
        msg = {'AuthenticationError': 'API key missing or invalid (ANTHROPIC_API_KEY)', 'RateLimitError': 'rate limited, try again shortly',
               'APIConnectionError': 'network error reaching the Claude API'}.get(name, f'{name}: {e}')
        return 500, {'error': msg}
