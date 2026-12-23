"""Cuts the supplied artwork into web-ready assets. Run from the project root."""
import numpy as np
from PIL import Image, ImageFilter
rng=np.random.default_rng(7)
O='public/art/'
S=2
src=Image.open('design-source/1.png').convert('RGB')
src=src.resize((src.width*S,src.height*S),Image.LANCZOS)
a=np.asarray(src).astype(float); r,g,b=a[...,0],a[...,1],a[...,2]
def dil(m,k): return np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(k)))>127
def ero(m,k): return np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MinFilter(k)))>127
bg=ero(np.abs(a-227).max(-1)<9,3); near=dil(bg,9)
teal=(b>r+4)
ink=np.where(teal[...,None],np.array([16,104,134.]),np.array([120,48,2.]))
al=np.clip((227-r)/(227-ink[...,0]),0,1)
cream=(r>236)&(r-b>14)
alpha=np.where(near&~cream,al,1.); alpha[alpha<.04]=0
rgb=np.where((near&~cream)[...,None],ink,a)
def save(rgb,alpha,name,box=None,size=None):
    im=Image.fromarray(np.dstack([rgb,alpha*255]).clip(0,255).astype('uint8'),'RGBA')
    if box: im=im.crop([v*S for v in box])
    if size: im.thumbnail(size,Image.LANCZOS)
    im.save(O+name,optimize=True)
    im.save(O+name.replace('.png','.webp'),quality=90)
BOX=(95,55,490,485)
save(rgb,alpha,'logo.png',BOX)
fig=dil(ero(cream,3),19)
fig[:, :165*S]=False; fig[:,420*S:]=False; fig[388*S:]=False
fm=np.asarray(Image.fromarray((fig*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1))).astype(float)/255
night=np.where(teal[...,None],np.array([116,190,208.]),np.array([238,190,112.]))
nrgb=rgb*fm[...,None]+night*(1-fm[...,None])
save(nrgb,alpha,'logo-night.png',BOX)
yy,xx=np.mgrid[:a.shape[0],:a.shape[1]]/S
wave=388-6*np.sin((xx-153)/277*np.pi)
inside=(xx>163)&(xx<421)&(yy>68+np.abs(xx-292)*.648+10)&(yy<wave-6)
inside|=fm>.5
save(nrgb,alpha*inside,'logo-figure.png',BOX)
save(nrgb,alpha*(~inside)*(yy>376)*((np.abs(xx-153)>9)&(np.abs(xx-430)>9)|(yy>384)),'logo-words.png',BOX)
save(nrgb,alpha*(yy<392*S),'logo-mark.png',(100,55,485,392))
# icon on ivory
ic=Image.new('RGBA',(256,256),(253,240,220,255)); m=Image.open(O+'logo.png').crop((0,0,395*S,335*S)); m.thumbnail((220,220)); ic.alpha_composite(m,((256-m.width)//2,(256-m.height)//2)); ic.save('app/icon.png')
# photographs: resampled only, the performer is untouched
def photo(f,out,box=None,scale=1.8):
    im=Image.open('design-source/'+f).convert('RGB')
    if f=='2.webp' and box and box[0]>600:
        # the poster's last letter "K" sits in the empty sky: blend it away
        z=np.asarray(im).astype(float).copy(); x0,x1,y0,y1=732,792,142,194
        t=np.linspace(0,1,y1-y0)[:,None,None]
        z[y0:y1,x0:x1]=z[y0-6:y0,x0:x1].mean(0)*(1-t)+z[y1:y1+6,x0:x1].mean(0)*t+rng.normal(0,1.2,(y1-y0,x1-x0,3))
        im=Image.fromarray(z.clip(0,255).astype('uint8'))
    if box: im=im.crop(box)
    im=im.resize((int(im.width*scale),int(im.height*scale)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6,45,3))
    im.save(O+out,quality=84); print(out,im.size)
photo('4.webp','singer-crimson.webp'); photo('3.webp','singer-moon.webp'); photo('2.webp','singer-marigold.webp',(712,42,1422,537))
photo('2.webp','palace.webp',(0,130,372,537))
# moon
N=640; y,x=np.mgrid[-1:1:N*1j,-1:1:N*1j]; R=np.sqrt(x*x+y*y)/.985
def noise(c):
    n=rng.random((c,c)); return np.asarray(Image.fromarray((n*255).astype('uint8')).resize((N,N),Image.BICUBIC)).astype(float)/255
f=sum(noise(c)*w for c,w in [(4,.42),(8,.27),(17,.16),(40,.09),(90,.06)])
f=(f-f.min())/(f.max()-f.min()); maria=np.clip((f-.5)*3.2,0,1)
v=.96-.3*maria+(noise(120)-.5)*.07
for _ in range(26):
    cx,cy=rng.uniform(-.85,.85,2); s=rng.uniform(.012,.05); d=np.hypot(x-cx,y-cy)/s
    v+=.05*np.exp(-(d-1)**2*9)-.06*np.exp(-d**2*2)
v*=np.sqrt(np.clip(1-R**2*.55,0,1))**.7
v=np.clip(v*1.12,0,1)
c=np.array([255,231,186.])*v[...,None]
A=np.clip((1-R)*N/3,0,1)
Image.fromarray(np.dstack([c,A*255]).clip(0,255).astype('uint8'),'RGBA').save(O+'moon.webp',quality=88)
