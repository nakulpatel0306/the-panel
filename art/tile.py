# Sets the rendered bars on the app's dark tile: python3 tile.py bars.png icon.png 1024
import sys
from PIL import Image, ImageEnhance, ImageFilter
import numpy as np
src,dst,N=sys.argv[1],sys.argv[2],int(sys.argv[3])
K=2; W=N*K
# Apple's grid: an 824 px tile inside 1024, corners a superellipse
m=round(W*100/1024); s=W-2*m
y,x=np.mgrid[0:W,0:W]; u=np.abs((x+.5-W/2)/(s/2)); v=np.abs((y+.5-W/2)/(s/2))
d=(u**5+v**5)**.2
mask=Image.fromarray((np.clip((1-d)*s/2+.5,0,1)*255).astype('uint8'))
t=(y-m)/s
top,bot=np.array([34,31,46]),np.array([9,8,13])
g=np.clip(1-np.hypot((x-W/2)/(s*.75),(y-m*.6)/(s*.8)),0,1)[...,None]**1.4
bg=bot+(top-bot)*g
rim=np.clip(1-np.abs((1-d)*s/2-1.5*K*N/1024)/(1.6*K*N/1024),0,1)[...,None]*np.clip(1-t*1.6,0.08,1)[...,None]
bg=bg+(np.array([190,188,220])-bg)*rim*.45
tile=Image.fromarray(np.clip(bg,0,255).astype('uint8')).convert('RGBA'); 
art=Image.open(src).convert('RGBA').resize((s,s),Image.LANCZOS)
# Blender's tone curve washes the lilac out, so it goes back in here
art=ImageEnhance.Color(art).enhance(1.75)
glow=art.filter(ImageFilter.GaussianBlur(s*.035)); glow.putalpha(glow.getchannel('A').point(lambda a:int(a*.28)))
tile.alpha_composite(glow,(m,m)); tile.alpha_composite(art,(m,m)); tile.putalpha(mask)
tile.resize((N,N),Image.LANCZOS).save(dst)
