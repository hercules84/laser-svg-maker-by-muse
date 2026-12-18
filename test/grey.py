# image -> raw 8-bit grey file + size, for the Node tests (transparent = white)
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
bg = Image.new('RGBA', im.size, (255,255,255,255)); bg.alpha_composite(im)
g = bg.convert('L'); open(sys.argv[2], 'wb').write(g.tobytes()); print(json.dumps({'w': g.width, 'h': g.height}))
