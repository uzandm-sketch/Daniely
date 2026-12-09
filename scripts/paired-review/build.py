"""Assemble the self-contained interactive gallery from the studio renders and model pack."""
from pathlib import Path
import argparse,base64,io,json,subprocess
from PIL import Image,ImageOps,ImageFilter
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]
SHAPES={'round':'Rond','oval':'Ovale','pear':'Poire','marquise':'Marquise','emerald':'Émeraude','princess':'Princesse','asscher':'Asscher','radiant':'Radiant','cushion':'Coussin','heart':'Cœur'}
def encoded(b):return base64.b64encode(b).decode()
def data(b):return 'data:image/webp;base64,'+encoded(b)
def webp(im,q=90):
 buf=io.BytesIO();im.save(buf,'WEBP',quality=q,method=4);return buf.getvalue()

def panel(kind,title,caption):
  alt="À l’oreille" if kind=='ear' else "Bracelet entier"
  angle="worn" if kind=='ear' else "complete"
  whole='<button data-action="whole" aria-pressed="false">Bracelet entier</button>' if kind=='bracelet' else ''
  return f'<article data-kind="{kind}"><h3>{title}</h3><div class="frame"><img alt=""><div class="canvas" hidden></div><span class="status" hidden role="status"></span></div><div class="buttons views" role="group" aria-label="Vues de la pièce"><button data-angle="front">De face</button><button data-angle="profile">De profil</button><button data-angle="{angle}">{alt}</button></div><div class="buttons orientation" hidden role="group" aria-label="Orientation et zoom"><button data-action="front">Face</button><button data-action="side">Profil</button>{whole}<button data-action="out" aria-label="Réduire le zoom">−</button><button data-action="in" aria-label="Agrandir">+</button></div><p class="caption">{caption}</p></article>'

def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('renders',type=Path);ap.add_argument('geometry',type=Path);ap.add_argument('output',type=Path);ap.add_argument('--only',nargs='+',choices=SHAPES)
 a=ap.parse_args();shapes={k:v for k,v in SHAPES.items() if not a.only or k in a.only}
 assets={'names':shapes,'photos':{},'crowns':{},'lighting':data((REPO/'public/images/orbit-studio.webp').read_bytes())}
 bare=Image.open(REPO/'public/images/prong-studs/ear.webp').convert('RGBA')
 for cut in shapes:
  # The accepted site crowns are already mapped for bottom-up texture coordinates in the 360 viewer.
  f=REPO/'public/images/prong-studs'/cut/'crown.webp';c=Image.open(f).convert('RGBA');c.thumbnail((350,450),Image.Resampling.LANCZOS)
  assets['crowns'][cut]=data(webp(c))
  for kind in ('ear','bracelet'):
   for style in ('halo','bezel'):
    folder=a.renders/kind/style/cut/'100'; row={};assets['photos']['/'.join((kind,style,cut))]=row
    for view in (['front','profile','complete'] if kind=='bracelet' else ['front','profile']):
     row[view]=data((folder/(view+'.webp')).read_bytes())
    if kind=='ear':
     sprite=Image.open(folder/'face-cutout.webp').convert('RGBA')
     framing=json.loads((folder/'framing.json').read_text())['front']
     h=round(sprite.height*float(framing['mmPerPixel'])*10.9);w=round(h*sprite.width/sprite.height)
     sprite=sprite.resize((w,h),Image.Resampling.LANCZOS);x,y=278-w//2,512-h//2
     scene=bare.copy();alpha=Image.new('L',scene.size);alpha.paste(sprite.getchannel('A'),(x,y+2));alpha=alpha.filter(ImageFilter.GaussianBlur(2)).point(lambda v:round(.32*v))
     shadow=Image.new('RGBA',scene.size,(72,35,15));shadow.putalpha(alpha);scene.alpha_composite(shadow);scene.alpha_composite(sprite,(x,y))
     row['worn']=data(webp(scene.convert('RGB'),90))
 js=subprocess.check_output([str(REPO/'node_modules/.bin/esbuild'),str(HERE/'review.ts'),'--bundle','--format=iife','--target=es2021','--minify'],cwd=REPO).decode()
 template=(HERE/'showcase.html').read_text()
 panels=panel('ear','Puces','Tige de 0,95 mm et poussette de 6 mm. Le poids indiqué est celui d’une centrale.')+panel('bracelet','Bracelet','Chaîne Forza de 1,8 mm et fermoir à anneau ressort.')
 a.output.parent.mkdir(parents=True,exist_ok=True)
 a.output.write_text(template.replace('__PANELS__',panels).replace('__JS__',js.replace('</script','<\\/script')).replace('__PHOTOS__',json.dumps(assets,ensure_ascii=False,separators=(',',':'))).replace('__GEOMETRY__',encoded(a.geometry.read_bytes())))
 print('Saved gallery with',len(assets['photos']),'references;',a.output.stat().st_size,'bytes.',flush=True)
if __name__=='__main__': main()
