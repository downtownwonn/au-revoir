import random, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
S=2.4; X=lambda x:(x+130)*S; Z=lambda z:(z+140)*S
W,H=int(260*S),int(235*S); o=[]
def P(pts): return " ".join(f"{X(x):.0f},{Z(z):.0f}" for x,z in pts)
def poly(pts,fill,extra=''): o.append(f'<polygon points="{P(pts)}" fill="{fill}" {extra}/>')
def path(pts,stroke,w,extra=''): o.append(f'<polyline points="{P(pts)}" fill="none" stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>')
def ell(x,z,rx,rz,fill,extra=''): o.append(f'<ellipse cx="{X(x):.0f}" cy="{Z(z):.0f}" rx="{rx*S:.0f}" ry="{rz*S:.0f}" fill="{fill}" {extra}/>')
def text(x,z,t,size=13,fill='#4f4656',w='600',anchor='middle'): o.append(f'<text x="{X(x):.0f}" y="{Z(z):.0f}" font-size="{size}" fill="{fill}" font-weight="{w}" text-anchor="{anchor}" paint-order="stroke" stroke="#ffffffaa" stroke-width="3">{t}</text>')
def cone(x,z,h,c): poly([(x-1.6,z+1),(x+1.6,z+1),(x,z-h)],c)
o.append(f'<rect width="{W}" height="{H}" fill="#dde8c8"/>')
poly([(35,-20),(120,-25),(128,30),(95,36),(40,42),(30,20)],'#e6ecd2')                       # big lawn
for k,(rx,rz,c) in enumerate([(62,42,'#c9dcb2'),(48,32,'#b9d0a0'),(34,22,'#a8c391'),(20,12,'#97b67f')]): ell(65+k*2,-100-k*2,rx,rz,c)   # hill
poly([(-130,-140),(130,-140),(130,-128),(60,-133),(0,-126),(-60,-132),(-130,-124)],'#7fa577')   # north ridge
random.seed(3)
poly([(-130,-124),(-10,-122),(5,-70),(-20,-40),(-60,-25),(-130,-20)],'#c3d8ae')                 # forest floor
pond_clear=lambda x,z: (x+85)**2/15**2+(z+48)**2/11**2<1.5
birch=lambda x,z: x>-40 and z>-78
for _ in range(360):                                                                           # metasequoia cones / birches
    x=random.uniform(-128,4); z=random.uniform(-120,-24)
    if pond_clear(x,z) or (z>-40 and x>-25) or (x>-15 and z<-60): continue
    if z>-28 + (x+130)*0.0 and x>-60: continue
    if (x+55)**2+(z+88)**2<11**2: continue
    if birch(x,z):
        o.append(f'<line x1="{X(x):.0f}" y1="{Z(z):.0f}" x2="{X(x):.0f}" y2="{Z(z)-11:.0f}" stroke="#fbf8f0" stroke-width="2.4"/>'); ell(x,z-5.5,1.6,2.2,'#e3ecb8')
    else: cone(x,z,6+random.random()*2.5,random.choice(['#7fa577','#6f9a6b','#8fb283']))
ell(-55,-88,9,8,'#6f9a6b','stroke="#5d8a5c" stroke-width="2"'); ell(-55,-89,6,5,'#86ad7d')        # big tree
path([(-8,-24),(-30,-45),(-55,-55),(-78,-62),(-100,-80),(-80,-105),(-55,-100),(-45,-110),(-10,-100),(20,-108),(50,-112),(65,-104)],'#f8f2e6',5)
poly([(15,-70),(60,-72),(85,-50),(80,-30),(52,-26),(18,-30)],'#f4e3ea')                          # flower field
for _ in range(240):
    x=random.uniform(18,82); z=random.uniform(-70,-28)
    o.append(f'<circle cx="{X(x):.0f}" cy="{Z(z):.0f}" r="2" fill="{random.choice(["#f2b8c4","#c8b8e8","#fbe2a0","#ffffff"])}"/>')
ell(72,-17,13,7,'#eef3dc')                                                                     # picnic
o.append(f'<rect x="{X(66):.0f}" y="{Z(-21):.0f}" width="{9*S:.0f}" height="{6*S:.0f}" fill="#f2b8c4" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>')
o.append(f'<rect x="{X(78):.0f}" y="{Z(-20):.0f}" width="{5*S:.0f}" height="{3*S:.0f}" fill="#e2bf98"/>')
poly([(-125,30),(-110,48),(-70,52),(-45,40),(-30,28),(-125,22)],'#cfe0b8')                      # marsh
for _ in range(120):
    x=random.uniform(-122,-35); z=random.uniform(26,50)
    o.append(f'<line x1="{X(x):.0f}" y1="{Z(z):.0f}" x2="{X(x)+2:.0f}" y2="{Z(z)-7:.0f}" stroke="#8fb283" stroke-width="1.6"/>')
ell(-82,8,36,20,'#bfd9ee','stroke="#f6f6f0" stroke-width="4"'); ell(-84,6,22,11,'#a9c9e6')       # lake
path([(-50,14),(-64,10),(-66,2)],'#e2bf98',5); poly([(-71,-3),(-61,-3),(-61,4),(-71,4)],'#e2bf98')   # lake deck
ell(-85,-48,13,9,'#f6f6f0'); ell(-85,-48,11,7.5,'#bfd9ee')                                       # pond
poly([(-130,52),(-60,47),(0,50),(60,46),(92,46),(98,60),(-130,95)],'#f8f2e6')                    # beach
poly([(-130,64),(-70,60),(-20,65),(40,59),(80,62),(96,64),(130,90),(130,95),(-130,95)],'#a9c9e6')
poly([(-130,74),(130,72),(130,95),(-130,95)],'#93b9df')
poly([(92,30),(130,24),(130,72),(118,74),(104,66),(96,52)],'#cdbfa6'); poly([(96,30),(130,26),(130,64),(116,66),(104,58),(98,46)],'#b7d09e')   # cliff
o.append(f'<rect x="{X(117):.0f}" y="{Z(46):.0f}" width="9" height="22" fill="#fffaf1" stroke="#e59fb0" stroke-width="2"/>'); poly([(116,46),(121.5,40),(127,46)],'#e59fb0')
river=[(58,-79),(50,-60),(44,-40),(36,-14),(34,-7),(18,-3.5),(9,1.2),(1.5,3.4),(-6,2.6),(-14,6),(-24,8.5),(-36,12),(-50,10)]
path(river,'#f6f6f0',9); path(river,'#a9c9e6',6)
for p in ([(-85,-39),(-88,-25),(-84,-12)], [(-62,24),(-58,38),(-55,52),(-52,62)]): path(p,'#f6f6f0',8); path(p,'#a9c9e6',5)
ell(58,-80,3,2.4,'#a9c9e6','stroke="#fff" stroke-width="2"')
o.append(f'<rect x="{X(-30):.0f}" y="{Z(-24):.0f}" width="{60*S:.0f}" height="{46*S:.0f}" rx="10" fill="#d5e4bf" fill-opacity="0.3" stroke="#7c74b0" stroke-width="2.5" stroke-dasharray="7 5"/>')
o.append(f'<rect x="{X(-11):.0f}" y="{Z(-11):.0f}" width="{10*S:.0f}" height="{7*S:.0f}" fill="#fbf3e4" stroke="#c4b3e6" stroke-width="3"/>'); poly([(-12,-11),(-6,-15),(0,-11)],'#c4b3e6')
for t in ([(7,26),(10,38),(30,44),(70,40),(100,30),(110,0),(95,-20),(84,-17),(80,-40),(70,-60),(66,-90),(65,-104)], [(-8,-24),(-5,-6)],
          [(7,26),(-20,40),(-45,44),(-60,46),(-95,40),(-110,25),(-112,0),(-100,-25),(-85,-38)], [(70,40),(100,42),(112,52),(119,58)]):
    path(t,'#b08a6a',3,'stroke-dasharray="2 7"')
for x,z in [(-58,46),(36,-12),(1,3),(-85,-30)]: o.append(f'<rect x="{X(x)-7:.0f}" y="{Z(z)-4:.0f}" width="14" height="8" rx="2" fill="#e2bf98"/>')
o.append(f'<circle cx="{X(66):.0f}" cy="{Z(-106):.0f}" r="8" fill="#fbe2a0" stroke="#cfa47c" stroke-width="3"/>')
# hill extras: gazebo, a fence line, pinwheels
poly([(86,-116),(90,-112),(90,-107),(86,-103),(82,-107),(82,-112)],'#c4b3e6','stroke="#fffaf1" stroke-width="2"')
path([(50,-96),(58,-101),(68,-98),(76,-96)],'#cfa47c',2.5,'stroke-dasharray="5 3"')
for x,z in [(52,-93),(57,-97),(62,-95),(67,-94),(72,-93)]:
    o.append(f'<line x1="{X(x):.0f}" y1="{Z(z):.0f}" x2="{X(x):.0f}" y2="{Z(z)-9:.0f}" stroke="#fffaf1" stroke-width="1.5"/>'); o.append(f'<circle cx="{X(x):.0f}" cy="{Z(z)-9:.0f}" r="3.2" fill="#f2b8c4" stroke="#fbe2a0" stroke-width="1.5"/>')
for gx in range(-120,131,40): o.append(f'<line x1="{X(gx):.0f}" y1="0" x2="{X(gx):.0f}" y2="{H}" stroke="#5f5560" stroke-opacity="0.13" stroke-dasharray="3 5"/>')
for gz in range(-120,96,40): o.append(f'<line x1="0" y1="{Z(gz):.0f}" x2="{W}" y2="{Z(gz):.0f}" stroke="#5f5560" stroke-opacity="0.13" stroke-dasharray="3 5"/>')
for x,z,t,s in [(0,-6,'① 정원과 집 (기존 그대로)',13),(85,12,'② 넓은 잔디밭',13),(72,-26,'피크닉',11),(50,-50,'③ 꽃밭',13),(66,-118,'④ 언덕·전망대·정자',13),(62,-88,'바람개비·울타리',10),(-80,-112,'⑤ 메타세쿼이아 숲',13),
                (-55,-74,'숲속 큰 나무',11),(-20,-66,'자작나무 숲',11),(-85,-60,'숲속 연못',11),(-95,10,'⑥ 호수',13),(-62,-6,'나무 데크',11),(-85,38,'⑥ 갈대밭',13),
                (10,56,'⑦ 모래사장',13),(10,84,'⑦ 바다',13),(112,36,'해안 절벽·등대',11),(56,-76,'샘',11)]: text(x,z,t,s)
text(-128,-130,'북(화면 위쪽) ▲  카메라는 항상 북쪽을 봄',11,'#fff','600','start')
o.append(f'<rect x="{X(85):.0f}" y="{Z(88):.0f}" width="{50*S:.0f}" height="5" fill="#4f4656"/>'); o.append(f'<rect x="{X(85):.0f}" y="{Z(91):.0f}" width="{3.6*S:.0f}" height="5" fill="#fff"/>')
o.append(f'<text x="618" y="{Z(86):.0f}" font-size="10" fill="#fff" text-anchor="end">50칸 (강아지 몸길이 3.6칸의 약 14배)</text>')
open('overview.svg','w',encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="system-ui, sans-serif">'+''.join(o)+'</svg>')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome'); pg=b.new_page(viewport={'width':624,'height':564}); pg.goto('file:///' + os.path.abspath('overview.svg').replace(os.sep, '/')); pg.screenshot(path='overview.png'); b.close()
print('ok')
