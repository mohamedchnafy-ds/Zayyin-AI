"""Convertit Quran Muaalem léger (obadx/muaalem-fastconformer-base-v1, licence QML 1.1) pour le navigateur.

Usage : muaalem_leger.py model.safetensors public/models/muaalem-leger-int8
Écrit cinq morceaux de moins de 25 Mio. Besoin de torch, onnx, onnxruntime, safetensors.
Architecture FastConformer de NVIDIA NeMo réécrite ici sans NeMo ; seule la sortie des phonèmes est gardée, sans [EOS].
"""
import torch,math,sys
from torch import nn
import torch.nn.functional as F
D,H,DK=512,8,64
class CConv2d(nn.Conv2d):
    def forward(s,x): return super().forward(F.pad(x,(2,1,2,1)))
class Attn(nn.Module):
    def __init__(s):
        super().__init__()
        for n in('q','k','v','out'): setattr(s,'linear_'+n,nn.Linear(D,D))
        s.linear_pos=nn.Linear(D,D,bias=False); s.pos_bias_u=nn.Parameter(torch.zeros(H,DK)); s.pos_bias_v=nn.Parameter(torch.zeros(H,DK))
    def forward(s,x,mask,pe,T):
        sp=lambda y:y.reshape(1,-1,H,DK)
        q,k,v=sp(s.linear_q(x)),sp(s.linear_k(x)).transpose(1,2),sp(s.linear_v(x)).transpose(1,2)
        p=sp(s.linear_pos(pe)).transpose(1,2)
        a=torch.matmul((q+s.pos_bias_u).transpose(1,2),k.transpose(-2,-1))
        b=torch.matmul((q+s.pos_bias_v).transpose(1,2),p.transpose(-2,-1))
        b=F.pad(b,(1,0)).reshape(1,H,-1,T)[:,:,1:].reshape(1,H,T,-1)[:,:,:,:T]
        w=torch.softmax((a+b)/8.0+mask,-1)
        return s.linear_out(torch.matmul(w,v).transpose(1,2).reshape(1,-1,D))
class FF(nn.Module):
    def __init__(s): super().__init__(); s.linear1=nn.Linear(D,4*D); s.linear2=nn.Linear(4*D,D)
    def forward(s,x): return s.linear2(F.silu(s.linear1(x)))
class Conv(nn.Module):
    def __init__(s):
        super().__init__(); s.pointwise_conv1=nn.Linear(D,2*D); s.depthwise_conv=nn.Conv1d(D,D,9,groups=D); s.batch_norm=nn.LayerNorm(D); s.pointwise_conv2=nn.Linear(D,D)
    def forward(s,x):
        x=F.glu(s.pointwise_conv1(x),-1).transpose(1,2); x=s.depthwise_conv(F.pad(x,(8,0)))
        return s.pointwise_conv2(F.silu(s.batch_norm(x.transpose(1,2))))
class Layer(nn.Module):
    def __init__(s):
        super().__init__(); s.feed_forward1=FF(); s.feed_forward2=FF(); s.conv=Conv(); s.self_attn=Attn()
        for n in('feed_forward1','feed_forward2','self_att','conv','out'): setattr(s,'norm_'+n,nn.LayerNorm(D))
    def forward(s,x,m,pe,T):
        x=x+s.feed_forward1(s.norm_feed_forward1(x))*.5; x=x+s.self_attn(s.norm_self_att(x),m,pe,T)
        x=x+s.conv(s.norm_conv(x)); x=x+s.feed_forward2(s.norm_feed_forward2(x))*.5
        return s.norm_out(x)
class Pre(nn.Module):
    def __init__(s):
        super().__init__(); s.conv=nn.Sequential(CConv2d(1,256,3,2),nn.ReLU(),CConv2d(256,256,3,2,groups=256),nn.Conv2d(256,256,1),nn.ReLU()); s.out=nn.Linear(5376,D)
    def forward(s,x): return s.out(s.conv(x.unsqueeze(1)).transpose(1,2).flatten(2))
class Enc(nn.Module):
    def __init__(s): super().__init__(); s.pre_encode=Pre(); s.layers=nn.ModuleList(Layer() for _ in range(17))
MAXT=1000
class FC(nn.Module):
    """mel [1,frames,80] -> logprobs [1,T,43] : sans [EOS], meme ordre que Tajweed v2"""
    def __init__(s,right=12,left=78):
        super().__init__(); s.encoder=Enc(); s.level_to_lm_head=nn.ModuleDict({'phonemes':nn.Linear(D,44)}); s.chunk=right+1; s.lc=left//(right+1)
        pos=torch.arange(MAXT-1,-MAXT,-1.).unsqueeze(1); d=torch.exp(torch.arange(0,D,2.)*-(math.log(10000.)/D)); pe=torch.zeros(2*MAXT-1,D); pe[:,0::2]=torch.sin(pos*d); pe[:,1::2]=torch.cos(pos*d); s.register_buffer('pe',pe,persistent=False)
    def forward(s,mel):
        x=s.encoder.pre_encode(mel)*math.sqrt(D); T=x.shape[1]; pe=s.pe[MAXT-T:MAXT+T-1].unsqueeze(0)
        c=torch.div(torch.arange(T),s.chunk,rounding_mode='floor'); d=c.unsqueeze(1)-c.unsqueeze(0)
        m=torch.where((d>=0)&(d<=s.lc),0.,-1e4).reshape(1,1,T,T)
        for l in s.encoder.layers: x=l(x,m,pe,T)
        y=s.level_to_lm_head['phonemes'](x); y=torch.cat([y[:,:,:1],y[:,:,2:]],-1)
        return torch.log_softmax(y,-1)
def load(p,**k):
    from safetensors.torch import load_file
    m=FC(**k); w={a:(b.squeeze(-1) if 'pointwise_conv' in a and a.endswith('weight') else b) for a,b in load_file(p).items() if not a.startswith('level_to_lm_head') or '.phonemes.' in a}
    r=m.load_state_dict(w,strict=False); assert not r.missing_keys,r.missing_keys; print('en trop',r.unexpected_keys); return m.eval()
if __name__=='__main__':
    from onnxruntime.quantization import quantize_dynamic,QuantType
    src,out=sys.argv[1:3]; m=load(src)
    torch.onnx.export(m,(torch.randn(1,400,80),),out+'-f32.onnx',input_names=['mel'],output_names=['logprobs'],dynamic_axes={'mel':{1:'frames'},'logprobs':{1:'steps'}},opset_version=18,dynamo=False)
    quantize_dynamic(out+'-f32.onnx',out+'.onnx',weight_type=QuantType.QInt8,per_channel=True,op_types_to_quantize=['MatMul','Gemm'])
    b=open(out+'.onnx','rb').read(); k=-(-len(b)//5)
    for i in range(5): open(f'{out}.{i}.onnx','wb').write(b[i*k:(i+1)*k])
    print('taille à reporter dans worker.ts :',len(b))
