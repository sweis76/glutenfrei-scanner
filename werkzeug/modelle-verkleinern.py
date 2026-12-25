# Verkleinert die Modelle: nur lateinische Zeichen, Gewichte als 8-Bit-Zahlen
import onnx,numpy as np
from onnx import numpy_helper as H, helper as h
def klein(m):
    init=list(m.graph.initializer);neu=[]
    for t in init:
        a=H.to_array(t)
        if a.dtype!=np.float32 or a.ndim<2 or a.size<2000: continue
        ax=tuple(range(1,a.ndim)) if a.ndim==4 else (0,)
        lo,hi=np.minimum(a.min(ax,keepdims=True),0),np.maximum(a.max(ax,keepdims=True),0);s=np.maximum((hi-lo)/255,1e-9)
        z=np.round(-lo/s);q=np.clip(np.round(a/s+z),0,255).astype(np.uint8);n=t.name
        m.graph.initializer.remove(t)
        m.graph.initializer.extend([H.from_array(q,n+'_q'),H.from_array(s.astype(np.float32),n+'_s'),H.from_array(z.astype(np.float32),n+'_z')])
        neu+=[h.make_node('Cast',[n+'_q'],[n+'_f'],to=1),h.make_node('Sub',[n+'_f',n+'_z'],[n+'_d']),h.make_node('Mul',[n+'_d',n+'_s'],[n])]
    alt=list(m.graph.node);del m.graph.node[:];m.graph.node.extend(neu+alt);return m
r=onnx.load('PP-OCRv6_rec_small.onnx');d=[p.value for p in r.metadata_props if p.key=='character'][0].split('\n')
assert len(d)==18708
import unicodedata
def lat(c):
    o=ord(c[0]);return len(c)==1 and (32<o<0x180 or 0x2010<=o<=0x2044 or c in '€™℮≤≥≈−×')
idx=[0]+[i+1 for i,c in enumerate(d) if lat(c)]+[18709];z=''.join(d[i-1] for i in idx[1:-1])
print(len(z),z)
for t in list(r.graph.initializer):
    if t.name in('linear_8.w_0','linear_8.b_0'):
        a=H.to_array(t)[...,idx];r.graph.initializer.remove(t);r.graph.initializer.append(H.from_array(a.copy(),t.name))
r.graph.output[0].type.tensor_type.shape.dim[2].dim_value=len(idx)
for p in r.metadata_props:
    if p.key=='character': p.value='\n'.join(z)
del r.graph.value_info[:]
onnx.checker.check_model(r);onnx.save(r,'rec_lat.onnx')
import os
onnx.save(klein(r),'rec_lat8.onnx');onnx.save(klein(onnx.load('PP-OCRv6_det_small.onnx')),'det8.onnx')
for f in['rec_lat.onnx','rec_lat8.onnx','det8.onnx']:print(f,os.path.getsize(f))
