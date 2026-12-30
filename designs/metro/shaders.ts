/**
 * The set, in metres, with the camera at the origin looking down -z:
 * platform edge 3.4 away, train from 3.4 to 6.0, billboard at 6.95.
 */
const COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
#define NEAR 3.4
#define FAR 6.0
#define WALL 6.95
#define FLOOR -1.0
#define EDGE 3.25
#define SHIFT vec2(0.,-.062)
#define MOD 5.3
#define SHELL_LO -1.0
#define SHELL_H 2.4
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
float sat(float x){ return clamp(x,0.,1.); }
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float aa(float d, float w){ return sat(.5-d/w); }
`;

export const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

/** One bay of the train side: two windows and a pair of doors. */
export const BAKE_SHELL = COMMON + /* glsl */ `
in vec2 uv;
layout(location=0) out vec4 o0; // normal.xy, roughness, solid
layout(location=1) out vec4 o1; // tint, occlusion
float pn(vec2 p, vec2 s){ // noise that repeats once per bay
  float n=max(1.,floor(MOD*s.x)); vec2 q=vec2(p.x/MOD*n,p.y*s.y); vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
  float a=mod(i.x,n),b=mod(i.x+1.,n);
  return mix(mix(hash(vec2(a,i.y)),hash(vec2(b,i.y)),f.x),mix(hash(vec2(a,i.y+1.)),hash(vec2(b,i.y+1.)),f.x),f.y); }
float pf(vec2 p, vec2 s){ return pn(p,s)*.5+pn(p+3.1,s*2.)*.27+pn(p+7.7,s*4.)*.15+pn(p+1.3,s*8.)*.08; }
float glass(vec2 p){
  float d=box(p-vec2(.865,.19),vec2(.595,.50),.13);
  d=min(d,box(p-vec2(2.64,.19),vec2(.60,.50),.13));
  d=min(d,box(p-vec2(3.985,.17),vec2(.30,.47),.09));
  return min(d,box(p-vec2(4.865,.17),vec2(.30,.47),.09));
}
bool door(vec2 p){ return p.x>3.55&&p.x<5.30&&p.y<.93; }
float height(vec2 p){
  p.x=mod(p.x,MOD);
  float h=.014, g=glass(p); bool D=door(p);
  if(!D){
    if(p.y<-.415&&p.y>-.955){ float t=(fract((p.y+.955)/.0772)-.5)*2./.84; h=abs(t)<1.?.020*sqrt(1.-t*t):-.006; }
    if(p.y>.755&&p.y<.99){ float t=(fract((p.y-.755)/.047)-.5)*2./.8; h=abs(t)<1.?.006+.010*sqrt(1.-t*t):-.002; }
  } else {
    h=-.012;
    float s=min(abs(p.x-4.425),min(abs(p.x-3.585),abs(p.x-5.265)));
    h-=.016*(1.-smoothstep(.004,.012,s));
    if(p.y<-.36&&p.y>-.37) h-=.004;
    h+=.004*(1.-smoothstep(.0,.004,box(p-vec2(4.425,-.47),vec2(.10,.032),.006)));
  }
  // jambs and drip rail
  h+=.020*(1.-smoothstep(.018,.028,min(abs(p.x-3.525),abs(p.x-5.275-.0))))*step(p.y,.95);
  h+=.030*(1.-smoothstep(.010,.018,abs(p.y-1.03)));
  h+=.016*(1.-smoothstep(.004,.009,abs(p.y-.742)))+.012*(1.-smoothstep(.004,.009,abs(p.y+.405)))*(D?0.:1.);
  // pressed frame, then the step down to the glass
  h+=(D?.013:.009)*exp(-pow((g-.030)/.013,2.));
  h=mix(h,-.030,1.-smoothstep(-.004,.010,g));
  // rivets
  vec2 r=vec2(mod(p.x+.055,.11)-.055,min(abs(p.y-.715),abs(p.y+.385)));
  if(!D) h+=.0028*sqrt(max(0.,1.-dot(r,r)/.000042))*step(dot(r,r),.000042);
  return h;
}
void main(){
  vec2 p=vec2(uv.x*MOD,SHELL_LO+uv.y*SHELL_H);
  float e=.0011;
  float h=height(p);
  vec2 g=vec2(height(p+vec2(e,0))-height(p-vec2(e,0)),height(p+vec2(0,e))-height(p-vec2(0,e)))/(2.*e);
  float occ=0.;
  for(int i=0;i<16;i++){ float a=float(i)*2.4; float r=.008+.055*float(i)/16.; occ+=clamp((height(p+r*vec2(cos(a),sin(a)))-h)/r,0.,1.2); }
  float ao=1./(1.+occ*.30);
  // sheet steel is never flat: slow buckles, dents, then the brushing
  vec2 w=vec2(pf(p+vec2(.03,0.),vec2(1.6,1.3))-pf(p-vec2(.03,0.),vec2(1.6,1.3)),pf(p+vec2(0.,.03),vec2(1.6,1.3))-pf(p-vec2(0.,.03),vec2(1.6,1.3)));
  float brush=pn(p,vec2(5.,900.))*.6+pn(p+2.,vec2(16.,420.))*.4-.5;
  float gl=glass(p); bool D=door(p);
  vec2 n=-g*.9+w*.20+vec2(pn(p,vec2(420.,60.))-.5,brush)*vec2(.012,.050);
  float dirt=pf(p,vec2(2.,2.4)); float runs=pf(p,vec2(28.,1.1)); float smut=pf(p+4.,vec2(9.,7.));
  float low=smoothstep(.1,-1.,p.y);
  float grime=sat((dirt-.42)*1.5+(runs-.5)*1.1*(.35+low)+low*.22);
  float rough=.24+.16*smut+.24*grime+(D?.10:0.);
  float under=smoothstep(.16,.0,gl)*step(p.y,-.25)*(runs-.35);
  vec3 tint=mix(vec3(.93,.96,1.),vec3(.40,.37,.34),grime*.62+sat(under)*.35);
  tint*=.86+.28*pn(p,vec2(3.,260.));
  float scr=smoothstep(.965,1.,pn(p+vec2(0.,p.x*.4),vec2(3.5,340.))); tint+=scr*.22; rough-=scr*.08;
  if(D) tint*=.80;
  float solid=smoothstep(-.013,-.009,gl);
  float rubber=smoothstep(.020,.013,gl); 
  tint=mix(tint,vec3(.028),rubber); rough=mix(rough,.55,rubber);
  if(p.y>1.055){ tint*=.35; rough=.6; }
  tint*=mix(.10,1.,smoothstep(-.972,-.952,p.y));
  o0=vec4(clamp(n*.25+.5,0.,1.),rough,solid); o1=vec4(sat(tint.r),sat(tint.g),sat(tint.b),ao);
}`;

/** Everything on the set that never moves, lit by the tubes; alpha = how much billboard light lands there. */
export const BAKE_SET = COMMON + /* glsl */ `
in vec2 uv; uniform vec2 fov; uniform vec4 board; uniform sampler2D stencil;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float tubeE(vec2 p){ return exp(-abs(p.y-1.36)*1.5); }
float pipe(float y, float r){ return r*sqrt(max(0.,1.-pow(y/r,2.))); }
vec2 tileId(vec2 p, out vec2 ed){ // 150 x 75 running bond
  float row=floor(p.y/.076); float x=p.x/.152+.5*mod(row,2.); vec2 id=vec2(floor(x),row);
  vec2 f=vec2(fract(x)*.152,p.y-row*.076); ed=min(f,vec2(.152,.076)-f); return id; }
float wallH(vec2 p){
  float h=0.;
  // riveted beam and the conduits hung beneath it
  float bm=abs(p.y-1.92);
  h+=.05*smoothstep(.012,0.,bm-.085)+.035*smoothstep(.01,0.,abs(bm-.10)-.012);
  vec2 r=vec2(abs(abs(mod(p.x+.42,2.02)-1.01)-.075),abs(p.y-1.92)-.035); h+=.018*smoothstep(.018,.010,length(r));
  h+=pipe(p.y-1.735-.012*sin(p.x*1.3),.020)+pipe(p.y-1.63,.032)+pipe(p.y-1.555,.012);
  float clamp1=smoothstep(.02,.0,abs(mod(p.x+.2,1.35)-.675)-.022); h+=.018*clamp1*smoothstep(.02,0.,abs(p.y-1.65)-.11);
  h+=pipe(p.y-1.235,.016)+pipe(p.y-1.165,.022)+.02*smoothstep(.008,0.,abs(p.y-1.09)-.018);
  // cable runs under the board, sagging between brackets
  float bayN=floor((p.x+.7)/2.7), sg=abs(sin((p.x+.7)*3.1416/2.7));
  for(int i=0;i<9;i++){ float f=float(i), r1=hash(vec2(f,3.+bayN)), r2=hash(vec2(f,8.));
    float y=-1.20-f*.044-sg*sg*(.02+.11*r1)+.012*sin(p.x*(1.1+r2)+f*2.); h=max(h,pipe(p.y-y,.007+.017*r2*r2)); }
  float br=smoothstep(.012,0.,abs(mod(p.x+.7,2.7)-1.35-1.35*sign(mod(p.x+.7,2.7)-1.35))-.035); 
  if(p.y<-1.16&&p.y>-1.62) h=max(h,.040*br);
  h+=.03*smoothstep(.01,0.,abs(p.y+1.66)-.035);
  // concrete panels behind it all
  if(p.y>-1.13&&p.y<1.06){ vec2 ed; tileId(p,ed); h+=.0025*smoothstep(.0015,.0045,min(ed.x,ed.y)); }
  return h;
}
vec3 stones(vec2 p){ // distance to stone centre, edge, id
  vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(hash(i+g),hash(i+g+31.)); float d=length(g+o-f); 
    if(d<a){ b=a; a=d; id=hash(i+g+77.); } else if(d<b) b=d; }
  return vec3(a,b-a,id); }
float bm_(vec2 p){ return abs(p.y-1.92); }
void main(){
  vec3 rd=normalize(vec3((uv*2.-1.)*fov+SHIFT,-1.));
  vec3 c=vec3(0); float s=0.; vec4 f=vec4(.5,.5,0.,0.);
  float tf=rd.y<0.?FLOOR/rd.y:1e6; vec3 pf=rd*tf;
  if(pf.z>-EDGE&&rd.y<0.){
    // platform
    vec2 q=pf.xz; float k=q.y+EDGE; // k: distance back from the edge
    float grime=fbm(q*vec2(3.,5.)), fine=fbm(q*70.), stain=fbm(q*vec2(1.3,2.4)+9.), speck=vn(q*340.);
    vec3 a; float gloss; vec2 n=vec2(0);
    if(k<.075){
      // cast nosing, rubbed pale by a million shoes, chipped along the lip
      float chip=smoothstep(.60,.72,fbm(q*vec2(17.,30.)))*smoothstep(.05,.0,k-.012);
      a=mix(vec3(.17,.168,.16),vec3(.34,.335,.32),smoothstep(.35,.7,fbm(q*vec2(6.,40.))))*(.6+.6*fine);
      a*=1.-.8*chip; a*=1.-.85*smoothstep(.004,.001,abs(mod(q.x+.4,1.8)-.9)); 
      a*=smoothstep(.0,.012,k)*.6+.4; gloss=.22; n=vec2(0.,-.5*smoothstep(.014,.0,k));
      a*=1.-.9*smoothstep(.006,.002,abs(k-.073));
    } else if(k<.385){
      // tactile paving: 300 mm plates of truncated domes
      vec2 t=vec2(mod(q.x+.07,.31),k-.075); vec2 pid=vec2(floor((q.x+.07)/.31),1.);
      vec2 g=mod(t-vec2(.005,.005),.060)-.030; float d=length(g);
      float dome=smoothstep(.0165,.0125,d);
      n=-g/.017*smoothstep(.0175,.014,d)*smoothstep(.0085,.0125,d)*.85;
      float wear=smoothstep(.42,.68,fbm(q*vec2(4.,8.)+3.)+.10*(hash(pid)-.5));
      vec3 yel=mix(vec3(.74,.43,.030),vec3(.62,.39,.060),hash(pid+3.));
      a=yel*(.62+.55*fine); a=mix(a,vec3(.13,.11,.085),wear*(dome>.5?.75:.42));
      a*=mix(.40+.30*(1.-grime),1.,dome);                                  // dirt settles between domes
      a*=1.-.45*smoothstep(.006,.0,d-.0165)*step(.0165,d);
      a*=1.-.88*smoothstep(.0045,.0015,min(t.x,.31-t.x)); 
      if(hash(pid+11.)>.90) a*=vec3(.55,.60,.66);                           // a replaced plate
      gloss=.16+.42*dome*(1.-wear*.5);
    } else {
      // 200 mm terrazzo tiles, laid with a dark border course
      float kk=k-.385; bool border=kk<.10; 
      vec2 sz=border?vec2(.40,.10):vec2(.20,.20); vec2 tp=border?vec2(q.x+.13,kk):vec2(q.x,kk-.10);
      vec2 id=floor(tp/sz), f2=(tp/sz-id)*sz; vec2 ed=min(f2,sz-f2); float gj=min(ed.x,ed.y);
      float grout=smoothstep(.0045,.0025,gj); float rnd=hash(id+(border?40.:3.));
      vec3 st=stones(q*105.+rnd*40.);
      vec3 base=border?vec3(.045,.047,.052):mix(vec3(.25,.245,.235),vec3(.32,.31,.29),rnd);
      vec3 chipc=mix(vec3(.10,.095,.09),vec3(.50,.47,.42),st.z);
      a=mix(base,chipc,smoothstep(.10,.25,st.y)*(border?.18:.55)); 
      a*=.62+.55*(1.-grime); a*=.88+.24*speck; a=mix(a,vec3(.020,.019,.018),grout);
      float broken=step(.93,hash(id+91.))*smoothstep(.50,.56,fbm(q*22.)); a=mix(a,vec3(.07,.065,.06),broken);
      n=(vec2(hash(id+5.),hash(id+6.))-.5)*.035+(vec2(vn(q*30.),vn(q*30.+5.))-.5)*.03;
      n+=vec2(sign(f2.x-sz.x*.5)*smoothstep(.009,.004,ed.x),sign(f2.y-sz.y*.5)*smoothstep(.009,.004,ed.y))*.10;
      gloss=mix(.56,.80,rnd)*(1.-.55*smoothstep(.45,.7,grime)); 
      float gum=0.; for(int i=0;i<2;i++){ vec2 gp=q*vec2(5.5,6.5)+float(i)*13.7; vec2 gi=floor(gp); vec2 o=vec2(hash(gi+1.),hash(gi+2.))*.7+.15; float gr=.035+.06*hash(gi+3.);
        gum=max(gum,step(.74,hash(gi+4.))*smoothstep(gr,gr*.7,length((fract(gp)-o)*vec2(1.,.9))+.03*(vn(q*90.)-.5))); }
      a=mix(a,vec3(.035,.034,.034),gum*.62); gloss*=1.-gum*.6; gloss*=1.-grout*.8;
      // stencilled warning, half worn away
      vec2 tx=vec2((q.x+.62)/1.24,(k-.50)/.155); 
      if(tx.x>0.&&tx.x<1.&&tx.y>0.&&tx.y<1.){ float m=texture(stencil,tx).r*smoothstep(.30,.52,fbm(q*vec2(26.,30.))+.12); m*=1.-.7*grout; a=mix(a,vec3(.56,.55,.50)*(.7+.4*fine),m*.85); gloss=mix(gloss,.3,m); }
      // mop water that never quite dried
      float wet=smoothstep(.49,.57,stain); a*=1.-.48*wet; gloss=mix(gloss,.985,wet); n*=1.-.85*wet;
    }
    vec3 E=vec3(.80,.88,.93)*(.78+.20*sin(q.x*.9+1.))*mix(1.,1.25,smoothstep(.3,.8,k)); 
    c=a*E; s=dot(a,vec3(.33))*.9;
    f=vec4(n*.5+.5,gloss,1.);
  } else {
    vec2 p=rd.xy*(WALL/-rd.z); 
    float e=.004; float h=wallH(p);
    vec2 g=vec2(wallH(p+vec2(e,0))-wallH(p-vec2(e,0)),wallH(p+vec2(0,e))-wallH(p-vec2(0,e)))/(2.*e);
    float occ=0.; for(int i=0;i<8;i++){ float k=float(i)*.785; occ+=clamp((wallH(p+.05*vec2(cos(k),sin(k)))-h)/.05,0.,1.); } float ao=1./(1.+occ*.7);
    vec3 N=normalize(vec3(-g*1.1,1.));
    float dust=fbm(p*vec2(1.3,2.6)),fine=fbm(p*vec2(38.,46.)), streak=fbm(vec2(p.x*11.,p.y*.7)), runs=fbm(vec2(p.x*23.,p.y*1.3+4.));
    float metal=smoothstep(.003,.010,h);
    vec3 a=mix(vec3(.030,.031,.033),vec3(.085,.082,.078),dust*dust*1.6)*(.45+.9*fine)*(.55+.8*runs);
    a=mix(a,vec3(.15,.16,.165)*(.35+.9*streak)*(.6+.6*fine),metal);
    if(bm_(p)<.115) a=vec3(.26,.27,.275)*(.35+.9*streak)*(.7+.5*fine);
    vec2 ted; vec2 tid=tileId(p,ted); float tile=step(-1.13,p.y)*step(p.y,1.06); float gloss_=0.;
    if(tile>.5){
      float rnd=hash(tid), grout=smoothstep(.0036,.0018,min(ted.x,ted.y)); bool trim=tid.y==11.||tid.y==-13.;
      vec3 tc=trim?vec3(.030,.075,.085):mix(vec3(.33,.32,.285),vec3(.42,.41,.37),rnd);
      if(hash(tid+7.)>.955) tc*=.55; if(hash(tid+17.)>.985) tc=vec3(.06,.055,.05);
      float soot=sat(.35+.9*dust-.25*p.y*.3)*.55+.42*smoothstep(.45,.8,runs)+.35*smoothstep(-.5,-1.13,p.y);
      a=tc*(1.-sat(soot)*.86)*(.85+.25*fine); a=mix(a,vec3(.025),grout); metal=0.;
      N=normalize(N+vec3(hash(tid+2.)-.5,hash(tid+3.)-.5,0.)*.10); gloss_=(1.-grout)*(1.-sat(soot)*.7);
    }
    if(p.y>2.05) a*=.10; if(p.y<-1.1) a*=mix(.30,.75,metal);
    vec3 L=normalize(vec3(0.,1.36-p.y,.16));
    float E=sat(dot(N,L))*1.5/(1.+pow((p.y-1.36)*1.9,2.));
    c=a*vec3(.80,.92,.98)*E*.8*ao;
    vec3 H=normalize(L+vec3(0,0,1)); c+=metal*vec3(.55,.64,.68)*pow(sat(dot(N,H)),50.)*.55*tubeE(p)*(.3+streak);
    c+=gloss_*vec3(.55,.64,.68)*pow(sat(dot(N,H)),90.)*.30*tubeE(p);
    // tubes: housings, lamps, sockets
    float k=mod(p.x+.52,1.04)-.52; 
    float hs=aa(box(p-vec2(p.x,1.415),vec2(9.,.075),.01),.01); c=mix(c,vec3(.05,.055,.06)*(.5+dust),hs);
    float lamp=aa(box(vec2(k,p.y-1.365),vec2(.455,.026),.02),.01); 
    c=mix(c,vec3(3.1,3.45,3.4)*(.86+.14*smoothstep(.455,.35,abs(k))),lamp);
    c+=vec3(.20,.24,.25)*exp(-abs(p.y-1.33)*9.)*(1.-lamp)*smoothstep(.56,.40,abs(k));
    // billboard frame
    vec2 b=p-board.xy; float d=box(b,board.zw,.012);
    float fr=smoothstep(.0,.005,d)*smoothstep(.078,.073,d);
    float bevel=exp(-pow((d-.066)/.006,2.))+.6*exp(-pow((d-.020)/.004,2.));
    vec3 frame=(vec3(.040,.043,.046)+vec3(.34,.38,.40)*bevel*(.35+.65*step(0.,b.y)))*(.55+.7*streak);
    c=mix(c,frame*(.25+.9*exp(-abs(p.y-1.36)*1.6)),fr);
    c*=1.-.75*smoothstep(.045,.0,abs(d-.080))*step(.076,d);
    // light spilled by the billboard
    vec2 o=max(abs(b)-board.zw,0.); float dist=length(o);
    float graze=.15+.85*sat(dot(N,normalize(vec3(-sign(b)*o,.05))));
    s=(a.g*1.1+metal*.05*streak)*graze*(.30*exp(-dist*1.1)+.55*exp(-dist*5.))*(1.-lamp)*ao;
    s+=gloss_*.10*pow(sat(1.-abs(dot(N.xy,vec2(1.))-.02)*7.),2.)*exp(-dist*2.6);
    s=mix(s,(.010+.075*exp(-max(d,0.)*150.)+.05*bevel)*(.5+streak),fr);
    // track bed glimpsed under the platform edge
    if(p.y<-1.70){ 
      float per=1./(-1.35-p.y); vec2 bq=vec2(p.x*17.,p.y*34.); vec3 st=stones(bq);
      float dome=sat(1.-st.x*1.15)*smoothstep(.02,.16,st.y); float lit=sat(.25+(bq.y-floor(bq.y)-.35)*.9);
      vec3 sc=mix(vec3(.050,.048,.046),vec3(.13,.125,.12),st.z)*dome*(.35+lit)*(.6+.7*fine);
      c=sc*.42; s=sc.g*.55;
      vec2 tq=vec2(mod(p.x+.3,.62)-.31,p.y+1.79); float tie=smoothstep(.008,0.,abs(tq.x)-.12)*smoothstep(.01,0.,abs(tq.y)-.055);
      vec3 wood=vec3(.030,.026,.024)*(.5+streak); c=mix(c,wood,tie); s=mix(s,.012,tie);
      float ry=p.y+1.905; float rail=smoothstep(.008,.0,abs(ry)-.030); 
      vec3 steel=mix(vec3(.030,.024,.020),vec3(.42,.46,.48),smoothstep(.012,.020,ry))*(.5+.6*streak);
      c=mix(c,steel*.8,rail); s=mix(s,.02+.20*smoothstep(.012,.020,ry),rail);
      float web=smoothstep(.02,0.,abs(p.y+1.955)-.02); c*=1.-.8*web; s*=1.-.8*web;
      c*=smoothstep(-2.02,-1.93,p.y)*.85+.15;
    }
    c*=smoothstep(5.8,2.5,abs(p.x))*.6+.4;
  }
  o0=vec4(c,s); o1=f;
}`;

/** The train, as seen by any ray. Shared by the camera and the wet floor. */
const TRAIN = /* glsl */ `
uniform sampler2D shell0, shell1, cards;
uniform float tail, len; uniform vec3 glowA, glowB; uniform float cut, cardRow;
float soft(float x,float a,float b,float s){ return smoothstep(a-s,a+s,x)-smoothstep(b-s,b+s,x); }
vec3 glowAt(float xn){ return mix(glowB,glowA,smoothstep(-.35,.35,xn-cut)); }
/** The dark platform behind the camera, as reflected in the steel. */
vec3 room(vec3 P, vec3 R, float r){
  vec3 c=mix(vec3(.010,.011,.014),vec3(.075,.085,.098),smoothstep(-.35,.6,R.y));
  if(R.z<.02) return c;
  float t=(2.6-P.z)/R.z; vec2 q=(P+R*t).xy; float d=min(t,14.)*r;
  // two runs of tubes over the platform, and the pale tiled wall they light
  float sy=.06+d*.42, sx=.10+d*.16;
  float bay=mod(q.x+1.3,3.1)-1.55;
  c+=vec3(1.,1.04,1.07)*3.9*soft(q.y,1.55,1.80,sy)*(.25+.75*soft(bay,-1.05,1.05,sx+.15))*.18/(.12+sy);
  c+=vec3(.82,.89,.97)*.92*soft(q.y,.1,1.45,sy+.22)*(.14+.86*soft(bay,-.50,.50,.42+sx));
  c+=vec3(.60,.72,.85)*1.3*soft(q.y,2.7,3.1,sy)*.2/(.12+sy);
  // the same advert glows on the opposite platform
  c+=glowAt(P.x)*.62*soft(q.y,-1.12,-.66,.08+sy*.55)*(.45+.55*soft(mod(q.x+2.2,5.2)-2.6,-1.9,1.9,.7));
  return c;
}
vec4 over(vec4 a, vec4 b){ return a+b*(1.-a.a); }
vec4 train(vec3 ro, vec3 rd, float blur){
  vec4 acc=vec4(0);
  if(rd.z>-.001) return acc;
  float tn=(-NEAR-ro.z)/rd.z, tm=(-4.62-ro.z)/rd.z, tr=(-FAR-ro.z)/rd.z;
  vec3 A=ro+rd*tn, M=ro+rd*tm, B=ro+rd*tr;
  float u=A.x-tail; float w=.0035+blur;
  bool nearHit=u>0.&&u<len;
  // end of the carriage, seen as it slides past
  float ex=u<0.?tail:tail+len; 
  if(!nearHit&&abs(rd.x)>1e-5){
    float te=(ex-ro.x)/rd.x; vec3 E=ro+rd*te;
    if(te>tn&&te<tr&&E.y<1.35&&E.y>-1.05){
      vec2 q=vec2(-E.z-NEAR-1.3,E.y); float s=sign(q.x);
      vec3 g=glowAt(A.x);
      float d=box(q-vec2(0.,.0),vec2(.40,1.02),.05), wn=box(q-vec2(0.,.28),vec2(.23,.40),.07);
      float side=abs(q.x), ww=.012+blur;
      // corrugated steel either side of the gangway door
      float rib=side>.62&&side<1.22&&E.y<.45?sin((E.y+.955)*81.4):0.;
      vec3 en=normalize(vec3(-1.,rib*.75+(vn(q*vec2(3.,2.))-.5)*.25,(vn(q*vec2(2.,3.)+7.)-.5)*.25));
      float up=.5+.5*en.y;
      float dirt=.55+.65*fbm(q*vec2(5.,2.3))-.35*smoothstep(.1,-1.,E.y)*fbm(q*vec2(22.,1.5));
      vec3 c=(vec3(.10,.112,.125)*up*up*1.5+g*(.035+.13*smoothstep(-1.3,1.2,q.x))*(.55+.9*(1.-up)))*dirt;
      c*=1.-.75*smoothstep(.030,.012,abs(d))*step(0.,d+.03);
      c*=mix(1.,.72,aa(d,ww));
      c=mix(c,vec3(.012),aa(wn-.035,ww));
      vec3 cab=vec3(.55,.52,.44)*(.35+.65*smoothstep(-.1,.7,q.y))*(.5+.5*smoothstep(.16,.10,abs(q.x-.02)))+vec3(1.6,1.5,1.3)*aa(box(q-vec2(0.,.60),vec2(.13,.012),.01),ww);
      c=mix(c,cab*.55,aa(wn,ww));
      // grab irons, safety chains, corner posts
      float bar=aa(box(vec2(side-.52,E.y-.05),vec2(.012,.62),.01),ww); c=mix(c,vec3(.34,.35,.35)*(.5+g*.6),bar);
      for(int i=0;i<3;i++){ float cy=-.20-.22*float(i)-.07*(1.-q.x*q.x/.2704); c=mix(c,vec3(.17,.17,.165),aa(abs(E.y-cy)-.009,ww)*step(side,.52)*.85); }
      c*=1.-.6*smoothstep(.02,.0,abs(side-1.24)); c*=1.-.7*smoothstep(.06,.0,1.3-side);
      c*=smoothstep(-1.02,-.90,E.y)*.85+.15; c*=1.-.6*smoothstep(.02,.0,abs(E.y-1.0));
      for(int i=0;i<2;i++){ vec2 l=vec2(abs(q.x)-1.02,q.y-(i==0?.72:-.62)); float k=box(l,vec2(.085,.045),.03);
        vec3 lc=i==0?vec3(1.,.96,.88):vec3(1.,.10,.05);
        c=mix(c,vec3(.02),aa(k-.022,.012)); c+=lc*(5.5*aa(k,.02+blur)+.30*exp(-max(k,0.)*16.)); }
      return vec4(c,1.);
    }
    return acc;
  }
  if(!nearHit||A.y<SHELL_LO-.06) return acc;
  vec2 st=vec2(u/MOD,(A.y-SHELL_LO)/SHELL_H);
  vec2 dx=dFdx(st)+vec2(blur/MOD,0.), dy=dFdy(st)+vec2(0.,blur/SHELL_H);
  if(blur>.0){ dx=vec2(blur/MOD,0.); dy=vec2(0.,blur/SHELL_H); }
  vec4 a=textureGrad(shell0,st,dx,dy), b=textureGrad(shell1,st,dx,dy);
  float solid=a.a;
  // steel
  vec3 N=normalize(vec3((a.xy-.5)*4.,1.)); vec3 V=normalize(-rd);
  vec3 R=reflect(-V,N); float nv=sat(dot(N,V));
  vec3 F=b.rgb*mix(vec3(.60,.615,.63),vec3(1.),pow(1.-nv,5.));
  vec3 c=F*room(A,R,a.z)*mix(.35,1.,b.a)*b.a*1.25;
  c+=b.rgb*(vec3(.016,.019,.022)+glowAt(A.x)*.020*smoothstep(.2,-.9,A.y))*b.a;
  // lamps over the doors
  float mu=mod(u,MOD); 
  for(int i=0;i<2;i++){ vec2 l=vec2(mu-(i==0?3.44:5.19),A.y-.80); float k=box(l,vec2(.10,.024),.01);
    float sh=box(l-vec2(0.,.055),vec2(.085,.05),.01);
    c=mix(c,vec3(.11,.085,.06)*(.5+l.y*4.),aa(sh,w*2.)); c+=vec3(1.9,1.62,1.25)*aa(k,w*2.);
    c+=vec3(.30,.24,.17)*exp(-max(k,0.)*13.)*step(l.y,.0)*b.rgb; }
  // carriage joints
  float cj=min(abs(u-len*.5),min(u,len-u)); c*=smoothstep(.0,.05,cj);
  // glass: a faint reflection of the platform
  vec3 Rg=reflect(rd,vec3(0,0,1)); vec3 gl=room(A,Rg,.05)*.045;
  acc=vec4(mix(gl,c,solid),mix(.10,1.,solid));
  if(solid>.995) return acc;
  // middle of the carriage: strip light, grab rail, poles
  float um=M.x-tail; vec4 m=vec4(0);
  if(um>-.4&&um<len+.4){
    float k=mod(um,1.325)-.6625; 
    float tube=aa(box(vec2(k,M.y-.845),vec2(.63,.020),.015),w*2.); m=vec4(vec3(2.7,2.55,2.25)*tube,tube);
    float cl=smoothstep(.875,.885,M.y); m=over(m,vec4(vec3(.10,.098,.09)*cl,cl));
    float pk=mod(um+.3,2.65)-1.325; float pole=aa(abs(pk)-.017,w*2.); float hi=exp(-pow((pk+.006)/.005,2.));
    m=over(m,vec4((vec3(.16,.17,.17)+hi*.75)*pole,pole)*.96);
    float rail=aa(abs(M.y-.60)-.013,w*2.); m=over(m,vec4((vec3(.18,.18,.17)+.6*exp(-pow((M.y-.606)/.005,2.)))*rail,rail)*.9);
  }
  acc=over(acc,m);
  // far wall, with its own windows onto the billboard
  float uf=B.x-tail;
  if(uf>0.&&uf<len&&acc.a<.99){
    vec2 p=vec2(mod(uf,MOD),B.y);
    float d=box(p-vec2(.865,.19),vec2(.595,.50),.11);
    d=min(d,box(p-vec2(2.64,.19),vec2(.60,.50),.11));
    d=min(d,box(p-vec2(3.985,.17),vec2(.30,.47),.08)); d=min(d,box(p-vec2(4.865,.17),vec2(.30,.47),.08));
    float wall=1.-aa(d+.012,w*3.);
    vec3 g=glowAt(A.x);
    vec3 f=mix(vec3(.075,.078,.074),vec3(.30,.295,.265),smoothstep(-.7,.95,p.y));
    f*=.82+.3*vn(vec2(uf*2.,p.y*90.)); f=mix(vec3(.010),f,smoothstep(.03,.05,d));
    f*=1.-.55*smoothstep(.012,.0,abs(p.x-3.40))-.55*smoothstep(.012,.0,abs(p.x-4.425));
    f+=g*.05*exp(-max(d,0.)*9.);
    if(p.y<-.40) f=mix(f,vec3(.055,.075,.12),.8);
    // car cards
    float cx=mod(uf+.02,1.325)-.6625; vec2 cq=vec2(cx,p.y-.865); float cd=box(cq,vec2(.60,.085),.008);
    vec2 cu=vec2(cq.x/1.2+.5,(cq.y/.17+.5)); float row=mod(floor((uf+.02)/1.325)+cardRow,8.);
    vec3 card=textureLod(cards,vec2(cu.x,(row+1.-cu.y)/8.),clamp(log2(max(blur,.0008)*500.),0.,5.)).rgb;
    f=mix(f,card*.95,aa(cd,w*2.)); 
    acc=over(acc,vec4(f*wall,wall));
    acc=over(acc,vec4(.004,.005,.005,.12));
  }
  return acc;
}
`;

export const TRAIN_PASS = COMMON + TRAIN + /* glsl */ `
in vec2 uv; out vec4 o; uniform vec2 fov; uniform float wide;
void main(){ o=train(vec3(0),vec3((uv*2.-1.)*fov*vec2(wide,1.)+SHIFT,-1.),0.); }`;

const BACKLIGHT = /* glsl */ `
/** Light from inside the box: full in the middle, falling away to a greener, dimmer edge. */
vec3 backlight(vec2 p, vec2 q, float in_){
  float lamp=.62+.66*exp(-dot(q*vec2(.72,.80),q*vec2(.72,.80))*1.15); lamp*=1.-.34*exp(-in_/.10);
  lamp*=.94+.12*fbm(p*vec2(.9,1.3)+3.);
  return lamp*mix(vec3(.86,1.,.80),vec3(1.05,1.,.92),smoothstep(.55,1.2,lamp));
}
`;

export const BAKE_PANEL = COMMON + BACKLIGHT + /* glsl */ `
in vec2 uv; out vec4 o; uniform sampler2D ad; uniform vec2 fov; uniform vec4 board;
/**
 * An ordinary backlit panel that has hung in a station for years: brightest in the middle, dust
 * settled along the bottom, grime in the corners, drips, wipe marks, scratches, two joins.
 * None of it changes, so it is drawn once per window size. Alpha is how clean, so how shiny, it is.
 */
vec4 panel(vec2 p){
  vec2 t=(p-board.xy)/board.zw*.5+.5; t.y=1.-t.y;
  vec3 c=pow(texture(ad,t).rgb,vec3(2.2));
  vec2 q=(p-board.xy)/board.zw, e=board.zw-abs(p-board.xy); float in_=max(min(e.x,e.y),0.);
  c*=backlight(p,q,in_);
  vec3 dirt=vec3(.050,.046,.028), dust=vec3(.205,.195,.135);
  // the plastic has yellowed unevenly
  float age=fbm(p*vec2(1.7,2.3)+11.); c*=mix(vec3(1.05,1.03,1.10),vec3(.90,.93,.66),smoothstep(.32,.68,age));
  // grime creeping in from the frame, thickest in the corners
  float cor=exp(-length(e)/.30), creep=exp(-in_/(.030+.11*fbm(p*vec2(3.,3.7)+5.)));
  c=mix(c,dirt,sat(.55*creep*fbm(p*vec2(9.,11.))*1.7+.50*cor*fbm(p*6.+2.)));
  // drips from the top edge, each fading at its own length
  float col=floor(p.x/.045), cx=fract(p.x/.045)-.5, r1=hash(vec2(col,3.)), r2=hash(vec2(col,9.));
  float run=step(.70,r1)*(1.-smoothstep(.05,.34,abs(cx+(vn(vec2(p.y*7.,col))-.5)*.35)))*exp(-max(e.y,0.)*step(0.,p.y-board.y)/(.08+.55*r2*r2))*step(0.,p.y-board.y);
  c*=1.-.34*run;
  // dust settled along the bottom and lying in a thin film everywhere
  float low=exp(-max(p.y-(board.y-board.w),0.)/(.055+.09*vn(vec2(p.x*2.3,1.))));
  float film=.13*smoothstep(.35,.75,fbm(p*vec2(2.6,4.)+30.))+.60*low*(.55+.7*fbm(p*vec2(30.,18.)));
  // somebody once wiped it with a sleeve: long arcs through the film
  vec2 w=p-vec2(board.x+board.z*.42,board.y-1.55); float arc=length(w); float wipe=smoothstep(1.12,1.18,arc)*(1.-smoothstep(1.44,1.52,arc))*(1.-smoothstep(.35,.85,abs(w.x)));
  film*=1.-.55*wipe; film+=.06*wipe*smoothstep(.45,.7,vn(vec2(arc*95.,atan(w.x,w.y)*3.)));
  c=mix(c,dust,sat(film));
  // specks, grain, hairline scratches
  vec2 g=p*95.; vec2 gi=floor(g); float sp=step(.975,hash(gi+7.))*(1.-smoothstep(.12,.42,length(fract(g)-.5+(vec2(hash(gi+1.),hash(gi+2.))-.5)*.4)*(1.+hash(gi+5.)*1.6))); c*=1.-.42*sp;
  c*=.93+.14*vn(p*310.); c*=.96+.08*vn(p*120.);
  for(int i=0;i<7;i++){ float f=float(i); vec2 o=board.xy+board.zw*(vec2(hash(vec2(f,1.)),hash(vec2(f,2.)))*1.8-.9); float an=(hash(vec2(f,4.))-.5)*1.5; vec2 v=mat2(cos(an),-sin(an),sin(an),cos(an))*(p-o);
    float len=.06+.22*hash(vec2(f,6.)); v.y+=.018*sin(v.x*9.+f); c+=vec3(.10,.10,.065)*(1.-smoothstep(.0006,.0022,abs(v.y)))*(1.-smoothstep(len*.6,len,abs(v.x)))*smoothstep(.3,.6,vn(vec2(v.x*60.,f))); }
  // three sheets of plastic, butted together
  if(board.z>1.6){ float j=min(abs(q.x-.3333),abs(q.x+.3333))*board.z; c*=1.-.55*(1.-smoothstep(.0015,.0045,j)); c*=1.-.14*exp(-j/.018); }
  return vec4(c,1.-.8*sat(film*2.));
}
void main(){ vec2 p=((uv*2.-1.)*fov+SHIFT)*WALL; o=box(p-board.xy,board.zw,0.)<.05?panel(p):vec4(0); }`;

export const COMPOSITE = COMMON + TRAIN + BACKLIGHT + /* glsl */ `
in vec2 uv; out vec4 o;
uniform sampler2D set0,set1,trainTex,ad,neon,panel; uniform vec4 plate; uniform float lit;
uniform vec2 fov; uniform vec4 board; uniform float wide,smear,seed; uniform vec2 bad; uniform vec4 spots[12]; uniform sampler2D litter;
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
/** How much of the station light reaches a point on the wall, given the state of the bad tube. */
float reach_(vec2 p){ vec2 q=(p-vec2(bad.x,1.36))/vec2(.62,.75); return 1.-(1.-bad.y)*.62*exp(-dot(q,q)); }
/** The billboard as the wet floor sees it: just its blurred colours and the light behind them. */
vec3 advert(vec2 p, float lod){
  vec2 q=(p-board.xy)/board.zw; vec2 e=board.zw-abs(p-board.xy);
  return lin(textureLod(ad,vec2(q.x,-q.y)*.5+.5,lod).rgb)*backlight(p,q,max(min(e.x,e.y),0.));
}
/**
 * A tube light clipped to the panel: a smoked glass cylinder between two metal caps, with red neon
 * letters inside it that blink. lit is the letters, 0 to 1.
 */
vec3 neonOn(vec3 c, vec2 p){
  vec2 q=p-plate.xy; float h=plate.w, w=fwidth(p.x)*1.2;
  if(box(q,plate.zw,0.)>.5) return c;
  float ax=abs(q.x), R=h*.80, capIn=plate.z-h*.52;
  // it hangs clear of the panel, so its shadow falls soft and low
  float body=box(q,vec2(plate.z-h*.06,R),R*.55), fall=box(q+vec2(0.,h*.36),vec2(plate.z-h*.10,R*.86),R*.6);
  c*=1.-.58*(1.-smoothstep(-h*.35,h*.40,fall));
  c+=vec3(.20,.006,.008)*lit*exp(-max(body,0.)/(h*.22));
  // clips: a steel strap behind each cap, with a screw above and below
  vec2 k=vec2(ax-(plate.z-h*.30),q.y); float strap=aa(box(k,vec2(h*.10,h*1.08),h*.05),w);
  vec3 st=vec3(.15,.155,.155)*(.75+.35*q.y/h)*(1.-.5*smoothstep(h*.05,h*.10,abs(k.x)));
  vec2 sc=vec2(k.x,abs(k.y)-h*.95); st=mix(st,vec3(.035),aa(length(sc)-h*.045,w));
  c=mix(c,st,strap);

  // glass: y across the cylinder gives the way its surface faces
  float gl=box(q,vec2(capIn+h*.16,R),h*.30), y=clamp(q.y/R,-1.,1.), nz=sqrt(max(1.-y*y,0.));
  vec2 t=vec2(.5)+vec2(.5,-.5)*q/plate.zw; vec3 n=texture(neon,t).rgb;
  // smoked, and thicker to look through towards the edges
  vec3 g=c*mix(.05,.13,nz)*vec3(1.,.93,.85)+vec3(.006);
  // the gas and the inside of the glass take the light of the letters
  g+=vec3(.50,.010,.016)*lit*(n.b*1.35+.12)*(.45+.55*nz);
  g+=vec3(.75,.012,.020)*lit*n.g*.85;
  g+=vec3(.55,.020,.022)*lit*smoothstep(.80,.97,abs(y))*(.35+n.b);
  // support wires holding the letters, running cap to cap
  float wire=aa(abs(abs(q.y)-h*.46)-h*.008,w); g=mix(g,vec3(.050,.046,.042)+vec3(.30,.01,.01)*lit*n.b,wire*.8);
  float core=smoothstep(.55,1.,n.g);
  g=mix(g,mix(vec3(.10,.012,.014)+.05*core,mix(vec3(1.5,.012,.022),vec3(2.4,.46,.33),core),lit),n.r);
  // reflections over the top: the ceiling tubes stretched along the shoulder, the floor along the belly
  float seg=1.-smoothstep(.40,.50,abs(mod(p.x+.52,1.04)-.52)); float dim=1.-(1.-bad.y)*step(abs(p.x-bad.x),.52);
  g+=vec3(.62,.70,.70)*exp(-pow((y-.70)/.055,2.))*(.35+.65*seg*dim)+vec3(.075,.085,.085)*exp(-pow((y-.55)/.16,2.));
  g+=vec3(.10,.10,.075)*exp(-pow((y+.80)/.05,2.));
  g+=vec3(.13,.13,.10)*pow(1.-nz,3.);
  g*=1.-.75*smoothstep(capIn-h*.14,capIn+h*.02,ax); // blackened near the electrodes, like any old tube
  c=mix(c,g,aa(gl,w));

  // end caps: spun aluminium with a crimped collar, and a stub where the cable goes in
  float cap=box(vec2(ax-(plate.z-h*.30),q.y),vec2(h*.24,R*1.04),h*.07);
  float cy=clamp(q.y/(R*1.04),-1.,1.); float u=(ax-(plate.z-h*.54))/(h*.48);
  float m=.055+.50*exp(-pow((cy-.62)/.13,2.))+.16*exp(-pow((cy-.1)/.35,2.))+.10*exp(-pow((cy+.72)/.10,2.));
  m*=1.-.55*pow(abs(cy),6.); m*=.90+.20*vn(vec2(p.x*900.,1.));
  m*=1.-.60*exp(-pow((u-.24)/.035,2.))-.45*exp(-pow((u-.34)/.03,2.)); m*=1.-.35*smoothstep(.80,1.,u);
  vec3 mc=vec3(.93,.98,1.)*m+vec3(.30,.006,.008)*lit*exp(-max(u,0.)/.12)*(1.-abs(cy)*.5);
  float stub=box(vec2(ax-(plate.z-h*.03),q.y),vec2(h*.05,h*.20),h*.02);
  c=mix(c,vec3(.02)+.05*exp(-pow((q.y/h-.1)/.05,2.)),aa(stub,w));
  return mix(c,mc,aa(cap,w));
}
void main(){
  vec3 rd=vec3((uv*2.-1.)*fov+SHIFT,-1.);
  vec4 s=texture(set0,uv), f=texture(set1,uv);
  float xn=rd.x*NEAR; 
  // only the train moves, so only the train smears
  vec2 tu=vec2((uv.x-.5)/wide+.5,uv.y); vec4 t=vec4(0);
  if(rd.x*NEAR<tail-smear-1.4||rd.x*NEAR>tail+len+smear+1.4) t=vec4(0);
  else if(smear<.0015) t=texture(trainTex,tu);
  else { float j=hash(gl_FragCoord.xy*1.7+seed); 
    for(int i=0;i<24;i++){ float k=(float(i)+j)/24.-.5; t+=texture(trainTex,tu+vec2(k*smear/(NEAR*fov.x*2.*wide),0.)); } t/=24.; }
  vec2 P=rd.xy*WALL; vec3 c=vec3(0);
  float d=box(P-board.xy,board.zw,.004);
  if(t.a>.996){ /* nothing shows through the steel */ }
  else if(f.a<.5){
    c=(s.rgb+s.a*glowAt(xn)*2.2)*reach_(P);
    // the tube itself: when it drops out only the heaters at the ends still glow
    vec2 l=vec2(P.x-bad.x,P.y-1.365); float tube=aa(box(l,vec2(.455,.026),.02),.01);
    float halo=exp(-abs(P.y-1.33)*7.)*smoothstep(.60,.36,abs(l.x));
    c*=1.-(1.-bad.y)*mix(.72*halo,.965,tube);
    c+=vec3(1.,.42,.14)*(1.-bad.y)*tube*(.10+.95*smoothstep(.30,.45,abs(l.x)));
    float in_=aa(d,fwidth(d)*1.2);
    if(d<.05){ vec4 face=texelFetch(panel,ivec2(gl_FragCoord.xy),0);
      // the ceiling tubes caught faintly in the plastic
      float ty=(P.y-(board.y+board.w*.80))/.045; float tx=1.-smoothstep(.40,.56,abs(mod(P.x+.52,1.04)-.52));
      face.rgb+=vec3(.045,.052,.050)*exp(-ty*ty)*tx*face.a*(1.-(1.-bad.y)*step(abs(P.x-bad.x),.52));
      vec3 sheet=neonOn(face.rgb,P); sheet*=.45+.55*(1.-smoothstep(-.014,0.,d)); c=mix(c,sheet,in_); }
  } else {
    float z=FLOOR/rd.y; vec3 Q=rd*z; vec2 q=Q.xz;
    float block=soft(Q.x,tail,tail+len,.7);
    c=s.rgb*(1.-.25*block)+s.a*glowAt(xn)*mix(.50,.10,block);
    vec2 n=(f.xy-.5)*2.; float gloss=f.z;
    vec3 acc=vec3(0);
    float j=hash(gl_FragCoord.xy+seed);
    for(int i=0;i<5;i++){
      float k=(float(i)+j)/5.-.5; float rr=(1.-gloss)*.30+.035;
      vec3 N=normalize(vec3(n.x+k*rr*.35,1.,n.y+k*rr));
      vec3 R=reflect(normalize(rd),N); if(R.z>-.05) continue; R.y=abs(R.y);
      vec4 t=train(Q,R,.035+rr*.12+smear*.4);
      vec3 W=Q+R*((-WALL-Q.z)/R.z); float bd=box(W.xy-board.xy,board.zw,.02);
      float xr=Q.x+R.x*((-NEAR-Q.z)/R.z);
      vec3 back=advert(W.xy,3.5+rr*7.)*smoothstep(.12+rr,-.05,bd);
      back+=vec3(1.5,1.7,1.7)*exp(-pow((W.y-1.36)/(.06+rr*.6),2.))*(1.-(1.-bad.y)*smoothstep(.66,.38,abs(W.x-bad.x)));
      acc+=t.rgb+back*(1.-t.a);
    }
    acc/=5.;
    float fr=.055+.75*pow(1.-sat(-normalize(rd).y),4.);
    c+=acc*fr*(.12+1.9*gloss*gloss);
    // the train's shadow pools along the edge and fades toward us
    c*=1.-block*(.80*smoothstep(.13,-.02,q.y+EDGE)+.28*smoothstep(.5,.0,q.y+EDGE));
    // litter: a dark contact patch that spreads and fades as the thing lifts off
    for(int i=0;i<12;i++){ vec4 l=spots[i]; if(l.z<=0.) continue;
      float r=l.z*(1.+l.w*2.2); float e=length((q-l.xy-vec2(0.,.022))*vec2(1.,1.25))/r;
      c*=1.-(.50*(1.-smoothstep(.75,1.6,e))+.38*(1.-smoothstep(.45,1.12,e)))/(1.+l.w*l.w*60.+l.w*5.); }
  }
  c=t.rgb+c*(1.-t.a);
  vec4 l=texture(litter,uv); c=l.rgb+c*(1.-l.a);
  o=vec4(min(c,vec3(12.)),1.);
}`;

export const DOWN = COMMON + `
in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float first;
void main(){ vec3 c=vec3(0); float w=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 s=texture(src,uv+vec2(x,y)*px*1.0).rgb; 
    if(first>.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.55,1.6,l)+.04; s/=1.+l*.12; } 
    float k=(x==0?2.:1.)*(y==0?2.:1.); c+=s*k; w+=k; }
  o=vec4(c/w,1.); }`;

export const UP = COMMON + `
in vec2 uv; out vec4 o; uniform sampler2D src,add; uniform vec2 px;
void main(){ vec3 c=vec3(0); float w=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float k=(x==0?2.:1.)*(y==0?2.:1.); c+=texture(src,uv+vec2(x,y)*px).rgb*k; w+=k; }
  o=vec4(c/w*.72+texture(add,uv).rgb,1.); }`;

export const GRADE = COMMON + `
in vec2 uv; out vec4 o; uniform sampler2D src,bloom; uniform float seed; uniform vec2 res;
vec3 film(vec3 x){ x=max(x,0.); return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); }
void main(){
  vec2 q=uv-.5; vec2 ab=q*dot(q,q)*.0035;
  vec3 c=vec3(texture(src,uv+ab).r,texture(src,uv).g,texture(src,uv-ab).b);
  c+=texture(bloom,uv).rgb*.085;
  c*=1.-.62*smoothstep(.25,.85,length(q*vec2(1.,.9)));
  float l=dot(c,vec3(.21,.72,.07));
  c=mix(c,mix(c,c*c*1.6+c*.2,.18),1.);
  vec3 g=film(c*.92); vec3 keep=c/(1.+l*.28); g=mix(g,clamp(keep,0.,1.),.35);
  g=pow(clamp(g,0.,1.),vec3(1./2.2));
  g=mix(g,g*vec3(.97,1.,1.035),1.-smoothstep(.0,.5,l));
  float n=hash(gl_FragCoord.xy+seed*61.)+hash(gl_FragCoord.xy+seed*61.+9.)-1.;
  g+=n*.030*(1.-.6*l);
  o=vec4(g,1.);
}`;

/** Rubbish on the platform: small meshes, lit by the station and by the billboard. */
export const LITTER_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t;
const vec2 SHIFT=vec2(0.,-.062);
uniform vec3 at; uniform vec4 turn; uniform vec2 fov; uniform float flap,clock;
out vec3 P,N; out vec2 T;
vec3 rot(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void main(){
  // loose sheets billow along their length
  float a=p.x*17.+p.z*9.-clock*5.; float amp=flap*.020;
  vec3 q=p; q.y+=amp*sin(a)*smoothstep(.0,.12,length(p.xz)+.02);
  vec3 m=n; m.x-=amp*17.*cos(a)*n.y; m.z-=amp*9.*cos(a)*n.y;
  P=rot(turn,q)+at; N=rot(turn,normalize(m)); T=t;
  P.y=max(P.y,-.9995);
  // x/z = uv*fov + shift, with the same lens shift as every other pass
  gl_Position=vec4((P.xy-SHIFT*-P.z)/fov,0.,-P.z);
  gl_Position.z=(-P.z-2.)/2.*(-P.z);
}`;
export const LITTER = COMMON + TRAIN + /* glsl */ `
in vec3 P,N; in vec2 T; out vec4 o;
uniform sampler2D art; uniform vec2 behind; uniform float shine; uniform vec4 board;
void main(){
  vec3 n=normalize(N), v=normalize(-P); vec2 t=T;
  if(!gl_FrontFacing){ n=-n; t+=behind; }
  vec3 al=pow(texture(art,t).rgb,vec3(2.2));
  float xn=P.x/-P.z*NEAR; float open=1.-soft(P.x,tail,tail+len,.7);
  // dim platform light from above and behind us, the tubes over the track, then the red board
  float sky=.5+.5*n.y; float occ=mix(.45,1.,smoothstep(-1.,-.93,P.y));
  vec3 li=vec3(.60,.63,.66)*sky*sky*.80+vec3(.62,.58,.52)*sat(dot(n,normalize(vec3(-.35,.75,.60))))*.62+vec3(.05);
  vec3 tb=normalize(vec3(0.,1.36,-6.9)-P); li+=vec3(.75,.85,.88)*sat(dot(n,tb)*.8+.2)*.32*open;
  vec3 bd=normalize(vec3(clamp(P.x,-board.z,board.z),board.y,-6.95)-P);
  vec3 red=glowAt(xn)*open; li+=red*sat(dot(n,bd)*.7+.3)*.55;
  vec3 c=al*li*occ;
  // highlights: the row of tubes and the board mirrored in waxy, foil and metal skins
  vec3 r=reflect(-v,n); float pw=mix(14.,60.,sat(shine-.6));
  vec3 sp=vec3(.95,1.,1.)*pow(sat(dot(r,normalize(vec3(-.25,.85,.35)))),pw)*1.1
    +vec3(.9,1.,1.)*exp(-pow((r.y-.30)/.07,2.))*smoothstep(.1,-.4,r.z)*open*.8
    +red*smoothstep(.35,.0,abs(r.y-.12))*smoothstep(0.,-.6,r.z)*.5;
  float fr=.04+.5*pow(1.-sat(dot(n,v)),5.);
  if(shine>1.2){ float m=sat(shine-1.2); vec3 env=vec3(.05)+vec3(.42,.45,.48)*smoothstep(-.1,.9,r.y); c=mix(c,al*env*1.5+c*.45,m); sp*=mix(vec3(1.),al*2.+.3,m*.5); fr=mix(fr,.55,m); }
  c+=sp*fr*shine*occ;
  o=vec4(c,1.);
}`;
