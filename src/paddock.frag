#version 300 es
precision highp float;
// @lighting
uniform float bench,hasLight;
uniform sampler2D paintMap;
in vec2 uv;
in vec3 P;
in vec4 N;
in vec3 delta;
flat in vec4 mat;
flat in vec3 spec;
out vec4 color;
float distance2(vec2 p){return dot(p,p);}
float pool(vec2 p){return 1./(1.+distance2(p));}
vec3 distanceColor(vec3 d,vec3 n){
    vec3 sun=normalize(vec3(9.18,31.8,3.799)-(P-delta));
    float angle2=distance2((d-sun).xy)+square(d.z-sun.z);
    float glow=.023/(.023+angle2);
    vec3 gold=vec3(1.,.647,.362)*glow;
    // Gently banded shadows under the canopy, then successive sunlit
    // silhouettes. All noise lives in world space, not on the screen.
    vec2 pos=vec2(P.x+.06*P.y,P.z-.12*P.x);
    vec3 uneven=texture(grainTex,pos*vec2(.007,.011)).rgb-.5;
    vec3 fine=texture(grainTex,pos*vec2(.041,.071)).rgb-.5;
    vec3 detail=texture(grainTex,pos*.194).rgb-.5;
    vec3 col;
    if(mat.a>0.&&mat.a<=3.){
        float shadow=smoothstep(.26,2.87,P.z+.11*uneven.r);
        float rock=texture(grainTex,(pos+fine.xy*.105)*vec2(.017,.0045)).r-.5;
        float wash=1.16-.366*mat.a;
        col=mix(vec3(.365,.351,.391),vec3(.982,.823,.673),wash);
        col+=vec3(.046,.043,.034)*rock+.032*uneven.g+.026*fine.b+.013*detail.b;
        col=mix(col,vec3(.861,.714,.593),.29-.271*shadow);
        col+=gold*.087;
    }else if(mat.a==11.||mat.a==12.){
        float crown=.027*uneven.r+.069*fine.r+.051*detail.b;
        col=mix(vec3(.323,.326,.354),vec3(.475,.449,.431),12.-mat.a)+crown;
        col+=vec3(.039,.031,.014)*smoothstep(.78,2.59,P.z);
        col+=gold*.119;
    }else{
        float incoming=max(0.,dot(n,sun));
        float hotRim=pow(1.-abs(dot(d,n)),4.);
        float row=P.x+.384*cos(P.z*.624);
        float shade=1.-.53*smoothstep(17.384,20.81,P.y)*(1.-smoothstep(.13,1.28,row));
        float sunShade=smoothstep(-.15,.44,sin(row*2.834+.596)*.5+.347);
        float truss=1.-.28*sunShade*(1.-shade);
        float support=1.-.33*exp(-square((P.y-16.098)/.128));
        float cut=1.-.225*exp(-square((P.y-14.14)/.165));
        float reflectivity=spec.x*(.119+.069*uneven.g+.058*detail.x);
        vec3 L=mat.rgb*mat.rgb*(vec3(.299,.402,.594)*(.674+.454*n.z)
              +vec3(1.,.657,.351)*incoming*1.74);
        L*=shade*truss*(.97+.077*fine.g+.129*detail.x+.07*uneven.r);
        L+=mat.rgb*(spec.z*spec.z*.219);
        L+=hotRim*vec3(.478,.299,.167)*spec.x+.003;
        float specGlint=pow(sat(dot(reflect(d,n),sun)),14.);
        L+=vec3(1.,.714,.402)*specGlint*spec.x*.487;
        L+=spec.x*mix(vec3(.011,.023,.057),vec3(.071,.052,.041),sat(P.z*.509))*smoothstep(-.03,.27,n.z);
        if(mat.a==4.){
            vec2 uv=P.xy*vec2(.14,1.87);
            float road=texture(grainTex,uv*.23).g;
            L*=.58+road*.713;
            L+=.143*gold;
            L*=support*cut;
        }
        col=film(L)*.927;
        float dust=.052+smoothstep(11.,30.,P.y)*.259;
        vec3 haze=mix(vec3(.834,.747,.69),vec3(1.,.711,.447),glow);
        col=mix(col,haze,dust);
        col+=vec3(1.,.602,.323)*(.095*glow+.128*sat(P.z*.33)*glow);
        col+=reflectivity*.086;
    }
    // Thin veiling flare only on objects beyond the pit aperture.
    return col+vec3(.413,.295,.158)*(.0026/(.0026+angle2))+
           vec3(.149,.061,.029)*(.002/(.002+square(sun.z-d.z)))*glow;
}
vec3 indoor(vec3 d,vec3 n){
    float ao=N.w*N.w;
    vec3 k=mat.rgb*mat.rgb;
    vec2 lathe=vec2(P.x+P.y*.782,P.z-.213*P.y);
    vec3 ripple=texture(grainTex,lathe*vec2(.014,.103)).rgb-.5;
    vec3 grit=texture(grainTex,lathe*.218).rgb-.5;
    float mottle=texture(grainTex,lathe*.0052).r-.5;
    k*=1.+.057*mottle+.062*ripple.x+.046*grit.b;
    float metal=spec.x,rough=max(.076,spec.y+ripple.g*.068+grit.r*.044);
    vec3 R=reflect(d,n);
    float fres=pow(1.-sat(dot(-d,n)),4.);
    vec3 haze;
    float top=sat(n.z*.68+.59);
    vec3 cold=vec3(.532,.719,1.);
    vec3 warm=vec3(1.,.463,.185);
    vec3 fill=vec3(.016,.022,.031)+cold*mix(.016,.176,top);
    float edgeLight=0.;
    float lift=1.;
    vec3 spill=vec3(0.);
    float hot=0.;
    if(bench<.5){
        vec2 wall=vec2(abs(P.x)-11.8,abs(P.y)-9.82);
        float slot=pool(vec2(max(wall.x,wall.y)+.213,(P.z-3.47)*1.04));
        float bay=pool((P.xy-vec2(6.83,7.95))*vec2(.51,1.62))+
            pool((P.xy-vec2(10.08,6.05))*vec2(1.62,.52))+
            pool((P.xy+vec2(9.94,6.17))*vec2(1.62,.52))+
            pool((P.xy-vec2(1.14,-8.09))*vec2(.53,1.62));
        float task=bay*pool(vec2((P.z-2.14)*1.45,0.));
        float ember=bay*pool(vec2((P.z-.606)*5.75,0.));
        vec3 source=normalize(vec3(.472,.554,.7));
        float raking=sat(dot(n,source));
        float gate=pool(vec2((abs(P.x)-4.3)*1.4,(P.y-9.1)*1.25));
        float window=pool(vec2(P.x*.45,(P.y+9.644)*2.7));
        // A broad area emitter shades the tool rows, not the panels behind.
        float shelf=pool(vec2(abs(P.x-6.85)*.38,(P.y-8.26)*1.85))+
            pool(vec2(abs(P.y-6.04)*.38,(P.x-10.53)*1.86))+
            pool(vec2(abs(P.y+6.16)*.38,(P.x+10.27)*1.86))+
            pool(vec2(abs(P.x-1.14)*.38,(P.y+8.37)*1.86));
        float cut=smoothstep(.69,1.13,P.z)*(1.-smoothstep(2.23,2.938,P.z));
        float amber=pool(vec2((P.x-7.24)*.49,(P.y-8.156)*.98));
        float sunshaft=smoothstep(-.8,1.8,-P.x+P.y*.432)
                      *smoothstep(-13.,-5.,P.x)*smoothstep(-4.,.32,-P.y);
        fill+=cold*(.326*slot+.716*task)*(.618+1.22*top)
             +vec3(.881,.92,1.)*(.78*gate+.393*window)*(.67+.47*top)
             +warm*(.553*ember+.182*gate+.22*sunshaft*(.18+raking));
        hot=slot*.183+task*.578+gate*.22;
        edgeLight=task+gate+slot*.52;
        lift=smoothstep(.0,.449,P.z)*.46+.54;
        haze=vec3(.011,.018,.033)+cold*task*.034+warm*(.081*ember+.156*gate);
        float wiper=pool(vec2((P.z-1.978)*1.631,(P.y+1.664)*.117));
        fill+=(cold*(.328+.684*top)+warm*.315*amber)*cut*shelf;
        haze+=cold*.025*shelf*cut+warm*.05*amber*cut;
        float accent=pool((P.xz-vec2(11.,2.47))*vec2(3.,1.86))*pool(vec2(0.,(P.y-2.42)*1.13));
        fill+=accent*vec3(.639,.47,.295)+.062*cold*wiper;
        // Reflected skylight follows the open bay. Only the light field,
        // never its silhouettes, is sampled from the offline probe.
        vec3 glow=env(probe(P),3.671);
        haze+=glow*glow*vec3(.226,.223,.252);
        fill+=glow*glow*vec3(.652,.799,1.);
        spill=warm*.163*sunshaft*pow(sat(dot(R,source)),9.);
    }else{
        float wall=max(abs(P.x)-13.4,abs(P.y)-10.55);
        float task=pool(vec2((P.z-8.15)*.913,(wall+.55)*1.29));
        float accent=pool((P.xy-vec2(-2.693,9.27))*vec2(.478,.77))*pool(vec2((P.z-7.4)*.71,0.));
        float window=pool((P.xy-vec2(0.,-9.61))*vec2(.239,1.37));
        fill+=cold*(.156+1.056*task)*(.469+.912*top)
              +warm*(.92*accent+.47*window);
        float strip=pool(vec2((P.z-8.743)*3.3,(wall+.51)*1.884));
        float runner=pool(vec2((P.z-5.775)*3.306,(wall+2.345)*1.613));
        // The segmented task lights are fixed to the tool boards. Separate
        // warm desk lamp and cool neutral strips keep the two bays legible.
        float nook=pool((P.xy-vec2(-2.57,9.12))*vec2(1.02,1.21));
        float bias=P.z-6.381;
        float cone=nook*pool(vec2(.0,bias*1.57));
        vec3 amber=vec3(1.,.543,.224);
        haze=cold*(.017+.049*task+.129*strip+.05*runner)+amber*(.133*accent+.07*window+.123*cone);
        fill+=amber*(cone*1.57+accent*.443)*(top+.48);
        vec3 L=vec3(-2.591,8.44,7.614)-P;
        spill+=amber*(.442/(.334+dot(L,L)))*pow(sat(dot(R,normalize(L))),7.);
        fill+=vec3(.528,.788,1.)*(.422*strip+.223*runner)*(top+.41);
        hot=.62*task;
        lift=.41+.59*smoothstep(3.27,7.43,P.z);
        edgeLight=1.27*task+accent;
        if(P.z<.004){
            k*=.57+.42*texture(grainTex,P.xy*.019).r;
            lift=.774;
        }
    }
    // Brushed edges reflect the strip fixtures, while the rubber grips
    // and powder coat remain soft and deep in the shadow returns.
    // Irradiance cards carry shadows and warm bounces from actual lamps.
    // Surfaces retain their analytic response when the bake is absent.
    float mapped=hasLight*step(.00001,uv.x);
    vec3 bounce=(exp2(6.*texture(paintMap,uv).rgb)-1.)*.125;
    bounce=1.36*bounce/(1.+.35*bounce);
    vec3 daylight=mix(vec3(.758,.898,1.093),vec3(.889,.962,1.009),bench);
    fill=mix(fill,fill*.388+bounce*daylight*.669,.863*mapped);
    float stripe=smoothstep(.426,.55,R.z)*(1.-smoothstep(.55,.783,R.z));
    float rim=pow(max(0.,dot(R,normalize(vec3(-.63,-.57,.55)))),8.);
    float r0=abs(R.z-.321-R.x*.181)+.028*ripple.r;
    float line=1.-smoothstep(.015,.039+.24*rough*rough,r0);
    float rail=1.-smoothstep(.021,.056+.29*rough*rough,abs(R.y+.472+R.z*.114));
    vec3 specular=cold*(stripe*.264+rim*.278+top*.073+fres*.171)*(.64+.72*edgeLight);
    specular+=vec3(.795,.874,1.)*(.282*line+.21*rail)*(.36+.93*edgeLight);
    specular+=vec3(1.,.71,.357)*pow(sat(dot(R,normalize(vec3(.074,.972,.221)))),13.)*.38;
    specular+=metal*(.071+fres*.11)*vec3(.59,.687,.933);
    vec3 f0=mix(vec3(.069),mat.rgb,metal);
    vec3 L=k*fill*(1.-metal*.53)+f0*(specular+spill)*(.28+1.523*square(1.-rough));
    if(mat.a==6.)L=.31*L+cold*(.014+.038*stripe+.02*fres);
    if(mat.a==8.)L*=.87;
    if(mat.a==9.)L*=.875+.107*sin(P.z*249.+ripple.y*.43);
    if(mat.a==7.)L*=.634;
    L*=.82+.234*smoothstep(.37,2.77,P.z);
    float ambient=mix(.118,1.,ao);
    L*=lift*mix(ambient,.37+.63*ambient,mapped);
    L+=.016*hot*k;
    if(mat.a==5.)L+=.026*vec3(.613,.76,.97)*(fres+top*.21);
    if(mat.a==7.)L+=k*.042;
    L+=k*min(1.19,spec.z*spec.z*.276);
    vec3 s=film(L)*.897+haze;
    float value=dot(s,vec3(.226,.682,.092));
    s=mix(vec3(value),s,1.061);
    s*=mix(vec3(.857,.931,1.051),vec3(1.,.986,.945),smoothstep(.144,.52,value));
    s+=vec3(.87,.911,1.)*smoothstep(.873,2.3,spec.z)*.136;
    return s;
}
void main(){
    vec3 n=normalize(N.xyz),d=normalize(delta);
    if(dot(n,d)>.0)n=-n;
    vec3 c=bench<.5&&P.y>10.23?distanceColor(d,n):indoor(d,n);
    vec3 q=d*axes;
    vec2 ndc=q.xy/q.z*zoom+shift;
    float corner=smoothstep(.35,1.47,length(ndc*vec2(.859,1.04)));
    if(bench>.5)c*=vec3(.794,.82,.856);
    c*=1.-.359*corner;
    color=vec4(c+grain()*.009,1.);
}
