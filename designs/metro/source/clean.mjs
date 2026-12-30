import {readFileSync,writeFileSync} from 'fs';
const [,,inp,outp]=process.argv; const sr=48000;
const raw=readFileSync(inp); const f=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length-raw.length%8));
const total=f.length/2, fade=Math.round(sr*.15); const N=2048,H=512;
let L=total-fade; L-=L%H;
const ch=[0,1].map(c=>{const x=new Float64Array(L);for(let i=0;i<L;i++){x[i]=f[i*2+c];if(i<fade){const t=i/fade;x[i]=x[i]*Math.sqrt(t)+f[(L+i)*2+c]*Math.sqrt(1-t)}}return x});
function fft(re,im,inv){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
for(let s=2;s<=n;s<<=1){const w=(inv?2:-2)*Math.PI/s;for(let q=0;q<s/2;q++){const c=Math.cos(w*q),d=Math.sin(w*q);for(let i=q;i<n;i+=s){const z=i+s/2,a=re[z]*c-im[z]*d,b=re[z]*d+im[z]*c;re[z]=re[i]-a;im[z]=im[i]-b;re[i]+=a;im[i]+=b}}}if(inv)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}}
const win=Float64Array.from({length:N},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N)));
const F=L/H,B=N/2+1; const spec=ch.map(x=>Array.from({length:F},(_,t)=>{const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++)re[i]=x[(t*H+i)%L]*win[i];fft(re,im);return{re,im}}));
// joint power, smoothed in time (circular) and across ~1/6 octave
const P=Array.from({length:F},(_,t)=>Float64Array.from({length:B},(_,k)=>spec.reduce((a,s)=>a+s[t].re[k]**2+s[t].im[k]**2,0)+1e-12));
const FS=P.map(p=>{const c=new Float64Array(B+1);for(let k=0;k<B;k++)c[k+1]=c[k]+p[k];return Float64Array.from({length:B},(_,k)=>{const w=Math.max(1,Math.round(k*.07)),a=Math.max(0,k-w),b=Math.min(B,k+w+1);return(c[b]-c[a])/(b-a)})});
const ts=[.1,.2,.4,.2,.1];const Q=FS.map((_,t)=>Float64Array.from({length:B},(_,k)=>ts.reduce((a,w,i)=>a+w*FS[(t+i-2+F)%F][k],0)));
const noise=Float64Array.from({length:B},(_,k)=>Q.map(q=>q[k]).sort((a,b)=>a-b)[Math.floor(F*.4)]);
const lerp=(x,pts)=>{if(x<=pts[0][0])return pts[0][1];for(let i=1;i<pts.length;i++)if(x<=pts[i][0]){const[a,b]=pts[i-1],[c,d]=pts[i];return b+(d-b)*Math.log(x/a)/Math.log(c/a)}return pts.at(-1)[1]};
const G=Q.map(q=>Float64Array.from({length:B},(_,k)=>{const hz=Math.max(20,k*sr/N);const floor=10**(lerp(hz,[[60,-7],[200,-5],[600,-6],[1000,-12],[2000,-20],[5000,-26]])/20);const over=lerp(hz,[[200,.7],[800,.85],[1500,1.25],[6000,1.5]]);return Math.max(floor,Math.sqrt(Math.max(0,1-over*noise[k]/q[k])))}));
const g2=G.map((_,t)=>Float64Array.from({length:B},(_,k)=>.25*G[(t+F-1)%F][k]+.5*G[t][k]+.25*G[(t+1)%F][k]));
const out=spec.map(s=>{const y=new Float64Array(L);for(let t=0;t<F;t++){const{re,im}=s[t];for(let k=0;k<B;k++){const g=g2[t][k]*(k*sr/N<28?0:1);re[k]*=g;im[k]*=g;if(k&&k<N/2){re[N-k]*=g;im[N-k]*=g}}fft(re,im,true);for(let i=0;i<N;i++)y[(t*H+i)%L]+=re[i]*win[i]/2}return y});
let pk=0;for(const y of out)for(const v of y)pk=Math.max(pk,Math.abs(v)); const k=.84/pk;
const pad=sr/2,n=L+2*pad,buf=Buffer.alloc(n*8);for(let i=0;i<n;i++)for(let c=0;c<2;c++)buf.writeFloatLE(out[c][(i-pad+L)%L]*k,(i*2+c)*4);
writeFileSync(outp,buf);
const db=v=>(10*Math.log10(v)).toFixed(1);const bands=[30,120,300,1000,2000,4000,8000,16000];
const quiet=(P)=>bands.slice(0,-1).map((a,i)=>{const e=P.map(p=>{let s=0;for(let j=Math.ceil(a*N/sr);j<bands[i+1]*N/sr;j++)s+=p[j];return s}).sort((a,b)=>a-b);return[e[Math.floor(F*.3)],e[Math.floor(F*.97)]]});
const A=quiet(P),Z=quiet(P.map((p,t)=>p.map((v,j)=>v*(g2[t][j]*k)**2)));
bands.slice(0,-1).forEach((b,i)=>console.log(`${b}Hz contrast before ${db(A[i][1]/A[i][0])} after ${db(Z[i][1]/Z[i][0])} dB; background change ${db(Z[i][0]/A[i][0])} dB`));
console.log('loop seconds',L/sr,'gain',k.toFixed(2));
