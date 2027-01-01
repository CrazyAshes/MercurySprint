#version 300 es
precision highp float;
// @lighting
in vec3 P,N;
in float ao;
in vec2 incident;
uniform sampler2D wearMap;
uniform vec4 coating;
uniform vec3 pigment;
uniform int finish;
uniform float kit,rise,opacity,bench;
out vec4 color;
float rectLight(vec2 d, vec2 span, float edge) {
  vec2 q=abs(d)-span;
  return 1.-smoothstep(-edge,edge,max(q.x,q.y));
}
// Table-only optics. Small parts use a nearby strip light and a longer,
// relatively dark flag rather than reflecting the entire pit at full strength.
vec3 instrument(vec3 n,vec3 v,vec3 r){
    vec3 c=pigment;
    float metal=coating.x, rough=coating.y;
    float nv=sat(dot(v,n));
    float fres=pow(1.-nv,4.);
    vec2 uv=vec2(P.x+.127*P.z,P.y*.624+P.z);
    vec3 grit=texture(grainTex,uv*.279).rgb-.5;
    float cut=texture(grainTex,vec2(.021*uv.x,.62*uv.y)).r-.5;
    float key=sat(dot(n,normalize(vec3(-.41,.61,1.))));
    float bounce=sat(dot(n,normalize(vec3(.23,-.792,.56))));
    float pool=exp(-square((P.x+.674-P.y*.211)/2.28)-square((P.y+.55)/2.082));
    float warm=exp(-square((P.x+1.782+.402*P.y)/1.14));
    float visibility=sat(.24+.76*incident.y);
    // Soft cylinders show the long edge of the light card; the adjacent
    // black strip makes a real shoulder readable on a shiny chamfer.
    float blur=clamp(.044+rough*rough*.74+.13*length(fwidth(r)),.046,.49);
    float strip=exp(-square((r.z-.392+.062*r.x+.036*P.y)/blur))*smoothstep(-.31,.23,r.y);
    float longKey=exp(-square((r.y-.283+.112*r.x-.071*P.y)/(.088+blur)))*smoothstep(-.03,.54,r.z);
    float shoulder=exp(-square((r.x+.402+.147*r.y)/(.09+blur)))*smoothstep(.03,.376,r.z);
    float caustic=exp(-square((r.z-.179+.137*r.y)/(.016+blur)))*smoothstep(-.14,.47,-r.x);
    float flag=smoothstep(-.061,.37,r.z)*(.55+.45*smoothstep(-.52,.12,r.y));
    vec3 rim=vec3(.69,.819,1.)*(.83*longKey+1.16*strip+.43*shoulder);
    vec3 tint=vec3(1.,.544,.204)*caustic*(.234+warm*.76)*(.61+.39*incident.x);
    vec3 source=env(probe(rayBox(P,r)),4.28+rough*3.2);
    vec3 bounceLight=vec3(.66,.742,.91)*(.133+.23*max(n.z,0.)+.24*bounce)+
                   vec3(.987,.947,.91)*(.39+.736*pool)*(.136+.85*key)*visibility;
    bounceLight+=vec3(.198,.079,.034)*max(-n.x,0.)*warm;
    vec3 metallic=vec3(.106,.117,.143)+source*source*.763+vec3(.3,.341,.401)*flag;
    metallic+=.318*bounceLight+(rim*visibility+tint)*1.77;
    metallic*=1.+(.149*cut+.135*grit.b)*metal;
    vec3 lit=mix(c*bounceLight,c*metallic,metal);
    lit+=((.015+.037*metal+.151*fres)*rim+tint*(.029+.171*fres))*visibility;
    lit+=vec3(.178,.206,.253)*fres*(.13+.87*bounce)*(.55+.45*pool);
    if(finish==17){
        // Cross-knurl locked to the curved handle, filtered once its pitch
        // approaches a pixel. Offset the angle by an integer number of teeth.
        vec2 local=P.yz-vec2(P.y< -1.4?-1.517:-1.291,.081);
        float polar=atan(local.y,local.x);
        vec2 helix=P.x*380.+vec2(18.,-18.)*polar;
        vec2 screen=fwidth(helix);
        vec2 tooth=(.5+.5*cos(helix))*(1.-smoothstep(vec2(1.42),vec2(4.51),screen));
        float pattern=(.44-tooth.x*tooth.y)*.83-.18*(tooth.x+tooth.y);
        lit*=1.+pattern+.08*grit.r;
        lit+=vec3(.043,.054,.063)*(tooth.x+.36*tooth.y)*key;
    }
    if(finish==20){
        // Alternating ply and subdued fibres on the exposed birch bevel.
        float u=abs(n.x)>.5?P.y:P.x;
        float wood=texture(grainTex,vec2(.008*u,.283*P.z+.001*sin(u*3.))).r;
        float stripe=cos(P.z*198.+.28*sin(u*3.52))* (1.-smoothstep(1.,4.,fwidth(P.z)*198.));
        lit=c*(.29+.61*bounce+.126*pool)*(.68+.387*wood+.144*stripe);
        lit+=vec3(.096,.053,.032)*pow(sat(n.z+.05),2.);
    }
    float occ=.268+.732*ao;
    if(finish==19){
        lit=(c*(.65+.127*grit.g)+vec3(.017,.022,.032)*bounce*key)*(.528+.633*pool);
        if(P.x<0.){
            vec2 b=P.xy+vec2(1.388,1.414);
            vec2 nut=abs(b-vec2(.0525,.007))-vec2(.0665,.097);
            vec2 washer=vec2(b.x-.35,b.y-.144*clamp(round(b.y/.144),-1.,1.));
            float edge=min(length(nut)-.046,length(washer)-.061);
            float clips=abs(b.y+.124*clamp(round(-b.y/.124),-1.,1.));
            float underWire=(1.-smoothstep(.014,.071,clips))*(1.-smoothstep(.118,.15,abs(b.x+.318)));
            occ*=(.227+.773*smoothstep(-.014,.023,edge))*(1.-.326*underWire);
        }
    }
    if(finish==18)lit=c*(.51+.44*key)+rim*.064;
    if(finish==15)lit+=vec3(1.,.211,.018)*.911;
    lit*=occ*(.697+.303*smoothstep(.0,.056,P.z));
    vec3 color=film(lit*.91);
    float task=.743+.293*pool+.091*bounce;
    float underside=mix(.69,1.,smoothstep(-.63,-.102,P.z));
    return color*task*underside;
}

// The near pit kit is solid geometry. One soft rectangular light reveals
// the turned bevels, a second warm light skims the foam and sidewalls.
vec3 kitFinish(vec3 n,vec3 v,vec3 r){
    float u=clamp(dot(n,v),.0,1.);
    float fres=pow(1.-u,3.6);
    float m=coating.x;
    vec2 point=vec2(P.x+.234*P.y,P.z+.625*P.y);
    float brushed=texture(grainTex,point*vec2(.026,.61)).r-.5;
    float peen=texture(grainTex,point*.231).g-.5;
    float rough=clamp(coating.y+.072*brushed+.061*peen,.105,.797);
    float b=rough*rough;
    vec3 albedo=pigment;
    float f=clamp(.53+.47*dot(n,normalize(vec3(-.523,-.58,.578))),0.,1.);
    float k=pow(sat(dot(n,normalize(vec3(-.222,.845,.527)))),2.11);
    float door=.26+.74*incident.x;
    float key=.31+.69*incident.y;
    float broad=exp(-square((r.z-.492+.091*r.y)/(.11+b)))*smoothstep(-.24,.43,-r.x);
    float ribbon=exp(-square((r.x+.247+.08*r.z)/(.044+.74*b)))*smoothstep(-.02,.45,r.z);
    float warm=exp(-square((r.z-.252-.18*r.x)/(.205+b)))*smoothstep(.06,.384,r.y);
    vec3 left=vec3(.724,.855,1.)*(.057+.196*n.z*n.z+.723*f*f)*key;
    vec3 right=vec3(1.,.706,.464)*k*door*1.15;
    vec3 card=vec3(.812,.866,1.)*(.318*key+broad*.84+ribbon*1.31);
    card+=vec3(1.,.722,.514)*(.13+warm)*door;
    vec3 bounce=vec3(.057,.065,.08)+.049*albedo;
    vec3 specular=card*(.088+fres*.47)*(1.-.812*b);
    vec3 lit=albedo*(left+right+bounce);
    lit=mix(lit+specular,lit*.48+albedo*card*(.64+.71*fres)+specular*.64,m);
    if(finish==6){
        // Broad grooves follow the tread in world scale, never the car's axles.
        float seam=1.-smoothstep(.011,.033,abs(fract((P.z-.012)/.246)-.5));
        float grainFade=1.-smoothstep(.005,.024,length(fwidth(point)));
        float bend=smoothstep(.57,.962,abs(n.z));
        float sunRim=smoothstep(.365,.847,r.y)*pow(sat(1.-abs(r.z-.263)),8.);
        float slip=smoothstep(.479,.873,r.z);
        lit=vec3(.0185,.022,.028)*(left+right*.47+.267)+card*(.013+.071*fres);
        lit+=vec3(.052,.066,.091)*(slip+.45*bend)*(.48+.27*brushed);
        lit+=vec3(.054,.045,.033)*sunRim*door;
        lit+=vec3(.019,.021,.026)*fres*(.46+.54*key);
        lit*=1.+.109*peen-.123*grainFade*seam;
    }
    if(finish==10)lit=albedo*(.378+.623*left+.37*right)+.19*specular;
    if(finish==12){
        float border=smoothstep(.05,.84,u);
        lit=albedo*(.13+.388*left+.26*right)+specular*(.471+.184*border);
        lit+=vec3(.032,.043,.059)*(.47+fres)*smoothstep(-.342,.068,r.z);
        lit+=vec3(.036,.052,.072)*fres*(.284+.716*key);
    }
    if(finish==2||finish==15)lit+=vec3(.336,.028,.004);
    if(finish==5)lit*=.7;
    if(finish==18)lit=vec3(.004,.018,.025)+.175*specular;
    if(finish==11){
        float strip=smoothstep(.05,.26,r.z)*(1.-smoothstep(.26,.55,r.z));
        lit+=vec3(.079,.116,.154)*strip*(.31+fres+.377*key);
        lit*=.92+.06*brushed;
    }
    // A long cool kicker follows the junction between the radio case and
    // its foam grip. The doorway gives the opposite side a narrow gold edge.
    float returnLight=pow(sat(dot(n,normalize(vec3(-.86,.31,.49)))),2.);
    float kicker=pow(sat(dot(r,normalize(vec3(-.77,.48,.341)))),5.);
    float doorway=smoothstep(3.,6.53,P.y);
    float falloff=.24+.76*doorway;
    if(finish==12 || finish==17 || finish==11 || finish==0){
        lit+=vec3(.036,.048,.073)*returnLight*(.45+.55*key);
        lit+=vec3(.176,.106,.056)*falloff*kicker*(.30+fres);
        lit+=vec3(.051,.062,.083)*falloff*fres*(.81+.24*key);
    }
    float visibility=.27+.73*ao;
    lit*=visibility*(.47+.53*smoothstep(.0,.115,P.z));
    vec3 finalTone=film(lit*.805);
    return finalTone*.924+vec3(.006,.009,.013);
}

void main(){
  vec3 n=normalize(N);
  vec3 v=normalize(eye*vec3(1,1,pass)-P);
  if(dot(v,n)<0.)n*=-1.;
  // The window mask is printed on clear touring plastic. Average the broad
  // planar reflection separately from the shaped creases of the mould.
  bool glass=finish==9 || (finish==3 && P.x>-1.25);
  if(glass){
    float localZ=P.z-rise;
    vec3 sideNormal=normalize(vec3((P.x-.14)*.112,sign(P.y)*(.86+.05*localZ),.35+.34*(localZ-.66)));
    vec3 screenNormal=normalize(vec3(P.x<0.?-.565:.458,P.y*.36,.91+.28*(localZ-.71)));
    bool door=finish==9;
    vec3 plane=door?sideNormal:screenNormal;
    n=normalize(mix(plane,dot(plane,n)<0.?-n:n,door?.087:.093));
    if(dot(v,n)<0.)n*=-1.;
  }
  vec3 r=reflect(-v,n);
  if(kit>1.5){
    color=vec4(instrument(n,v,r)+grain()*.006,opacity);
    return;
  }
  if(kit>.5){
    color=vec4(kitFinish(n,v,r)+grain()*.005,opacity);
    return;
  }
  // The key and the softbox are visibility samples from the exported
  // model, so the wing, screws and raised arches also mask the direct light.
  float doorVis=incident.x;
  float topVis=incident.y;
  // Project the mullions of the open bay across the roof and front arch.
  // The window and the floor below share the same oblique beam coordinates.
  float doorPlane=P.x-.429*P.y+.977+.222*P.z;
  float pillar=exp(-square((doorPlane-.741)/.237))+.48*exp(-square((doorPlane+1.522)/.183));
  float sideLit=sat(dot(n,normalize(vec3(.792,1.89,1.))));
  float beam=exp(-square((P.x-.42*P.y+.352)/1.97));
  float morning=1.-max(studio,bench);
  vec3 doorColor=mix(vec3(1.,.818,.605),vec3(1.22,.685,.291),morning);
  vec3 sun=doorColor*(.41+.59*beam)*doorVis*sideLit*(1.-.75*pillar);
  float keyStrip=sat(.32+.68*dot(n,normalize(vec3(-.41,.61,1.))));
  float task=bench*exp(-square((P.x+.65-.216*P.y)/2.39)-square((P.y+.41)/2.186));
  float softVis=.69+.31*topVis;
  float zLocal=P.z-rise;
  vec2 coords=vec2(P.x+.415*P.y,P.y*.741+zLocal);
  // Object-space surface structure, filtered by the footprint of the pixel.
  vec3 fine=texture(grainTex,coords*.537).rgb-.5;
  float pore=texture(grainTex,coords*.177).b-.5;
  float variance=texture(wearMap,coords*.185).r-.5;
  float metal=coating.x, rough=coating.y;
  float nv=sat(dot(n,v));
  float Fres=pow(1.-nv,4.);
  rough=clamp(rough+.063*variance+.021*pore,.068,.847);
  float blend=rough*rough;
  float matte=1.-metal;
  float ambient=smoothstep(.012,.46,P.z);
  float access=mix(.113,1.,ao*ao)*mix(.432,1.,ambient);
  vec3 c=pigment;
  // Decal finishes and real moulded surfaces have different reflection lobes.
  if(finish==1){c=base;}
  if(finish==2){c=hue*coating.w;}
  float facing=dot(n,normalize(vec3(-.52,-.57,.82)));
  float key=sat(facing);
  float sky=.13+.56*sat(n.z*.56+.44)+.24*sat(n.y);
  vec3 irradiance=vec3(.854,.94,1.08)*sky+vec3(1.,.935,.89)*key*.49+
    vec3(.78,.87,1.01)*.23*sat(n.x+.25);
  if(finish==6){ // warm dark rubber, including fine rubber texture
    vec2 p=vec2(P.x+.61*P.y,P.z+.52*P.y);
    c*=mix(.64,1.24,texture(grainTex,p*1.7).r);
    irradiance*=.75;
  }
  if(finish==7){
    // The punched mesh is a pair of interlaced rectangular lattices.
    // Filter the lips to the projected footprint to avoid moire at distance.
    vec2 uv=vec2(abs(n.x)>.45?P.y:P.x,zLocal+.163*P.x)*32.;
    vec2 pitch=vec2(1.7320508,1.);
    vec2 a=mod(uv+.5*pitch,pitch)-.5*pitch;
    vec2 b=mod(uv,pitch)-.5*pitch;
    vec2 cell=dot(a,a)<dot(b,b)?a:b;
    float h=max(abs(cell.y),.8660254*abs(cell.x)+.5*abs(cell.y));
    float footprint=length(fwidth(uv));
    float aa=clamp(.37*footprint,.025,.172);
    float lip=smoothstep(.407-aa,.407+aa,h)*(.83+.56*cell.y);
    float f=1.-smoothstep(.49,.943,footprint);
    c*=mix(.414,.032+1.56*lip,f);
    access*=mix(.436,.09+.96*lip,f);
    c+=vec3(.016,.021,.028)*f*lip*smoothstep(-.21,.38,cell.y);
  }
  if(finish==8){
    // The twill is locked to the removable part. Average the bundles out
    // below a pixel rather than introducing crawling moire on the wing.
    vec2 weave=vec2(P.x+.47*P.y+zLocal,P.y-.51*P.x-zLocal)*373.;
    vec2 phase=cos(weave);
    float resolved=1.-smoothstep(1.35,4.23,length(fwidth(weave)));
    float bundle=phase.x*phase.y+.34*phase.x;
    c*=.97+.36*bundle*resolved;
    rough+=.024*bundle*resolved;
  }
  vec3 lv=probe(rayBox(P,r));
  float probeD=log2(float(textureSize(environment,0).x)/6144.);
  // A tight fender radius may reflect dozens of panorama texels into one
  // screen pixel. Filter both paint lobes before recovering bright lights.
  // Work on unit directions so crossing the longitude seam does not add blur.
  vec3 dx=dFdx(lv),dy=dFdy(lv);
  float cone2=max(dot(dx,dx),dot(dy,dy));
  float rimLod=clamp(.5*log2(1.+cone2*1368900.),0.,7.65);
  float spread=max(mix(1.76,6.28,sqrt(rough)),rimLod+.47)+probeD;
  vec3 ref=mix(radiance(env(lv,spread)),radiance(env(lv,spread+1.12)),.36);
  // A warm aperture reflected in the upper part of a concave shoulder.
  // The same direction lights the pad, the equipment and the transparent coat.
  vec3 keyDirection=normalize(vec3(.317,.942,.163));
  float highlight=sat(dot(r,keyDirection));
  float edgeKey=sat(dot(n,keyDirection));
  float featherKey=clamp(max(length(dFdx(r)),length(dFdy(r))),0.,.148);
  float crescent=1.-smoothstep(.0012,.026+featherKey*.50+blend*.18,1.-highlight);
  float duskLight=doorVis*morning;
  // Long studio cards shape the clear coat. They are fixed in world space.
  vec2 hit=P.xy+r.xy*(4.5-P.z)/max(.04,r.z);
  float feather=.461+blend*9.5+min(.857,length(fwidth(r))*3.2);
  float longbox=rectLight(hit-vec2(-1.,-2.23),vec2(4.36,.423),feather)
    +rectLight(hit-vec2(.4,2.60),vec2(5.71,.32),feather)
    +rectLight(hit-vec2(-2.99,.31),vec2(.296,2.72),feather);
  float broad=rectLight(hit-vec2(.8,-.06),vec2(3.1,1.49),1.4+feather);
  float soft=1.0-smoothstep(.03,.22+rough*.40,abs(r.z-.24));
  float edgelight=exp(-square((r.z-.11)/(.032+.44*blend)));
  vec3 cards=vec3(.84,.94,1.)*(longbox*(1.-rough)*2.13+broad*.97)*step(0.,r.z)+
    vec3(.78,.875,1.)*(soft*.52+edgelight*.32)*sat(.58-.65*r.y);
  vec3 warm=vec3(1,.15,.022)*(.44*exp(-square((r.z-.067)/(.022+blend*.24)))*sat(-r.y)
        +.63*sat(dot(r,normalize(vec3(.74,.47,.18))))*exp(-square((r.z-.08)/.25)));
  vec3 probeLight=ref;
  // Reflections from the long pit door, a warm vertical strip and one large
  // negative-fill flag. All are evaluated on the reflected ray, in world space.
  vec2 gate=P.xz+r.xz*(7.926-P.y)/max(.041,r.y);
  vec2 sideCard=P.yz+r.yz*(-6.794-P.x)/min(-.043,r.x);
  float frontLight=step(0.,r.y)*rectLight(gate-vec2(-2.1,2.9),vec2(4.36,.477),.19+rough*1.7);
  float stripLight=step(r.x,0.)*rectLight(sideCard-vec2(2.06,2.6),vec2(.316,2.41),.227+rough*1.14);
  float ceiling=exp(-square((r.z-.43)/(.038+blend*.46)))*smoothstep(-.05,.895,r.y);
  float satin=exp(-square((r.z-.23)/(.16+.54*blend)))*sat(r.x*.86+.38);
  float ribbon=exp(-square((r.z-.096)/(.025+blend*.23)))*sat(.7*r.x-.62*r.y);
  vec3 rail=(.54*satin+1.22*ribbon)*vec3(1.,.237,.059);
  vec3 highlights=vec3(.69,.838,1.)*(3.82*frontLight+1.19*ceiling+2.64*stripLight);
  ref=ref*.54+cards*1.12+warm*.83;
  if(r.z<0.)ref=mix(ref,vec3(.082,.088,.091)*(.42+ambient*.74),smoothstep(.03,.54,-r.z));
  vec3 spec=mix(vec3(.042),c,metal);
  spec=mix(spec,vec3(1.),Fres*(.972-rough));
  vec3 lit=(c*(irradiance*softVis+.237*sun)*matte+spec*ref*(1.-blend*.64))*access;
  if(finish==1){
    // Flake coat and clear skin. The broad base sees a soft garage, while
    // the thin transparent return resolves fluorescent rails and the pit door.
    float flank=smoothstep(.54,.912,abs(P.y))*smoothstep(.45,.974,abs(n.y));
    float sideFlag=exp(-square((zLocal-.399-.061*P.x)/.165));
    float shoulder=exp(-square((zLocal-.673-.071*P.x)/.121));
    float seam=exp(-square((length(vec2(abs(P.x)-1.29,max(.0,zLocal-.325)))-.367)/.022));
    float flankLight=exp(-square((P.x+.53-.47*P.y+.18*zLocal)/.995));
    float hard=smoothstep(.08,.87,r.z);
    float baseLight=.392+.42*sat(n.z)+.244*key;
    vec3 broadRay=radiance(env(lv,max(rimLod+.6,6.11+variance*.29)+probeD));
    // A gently mottled clear finish stays attached to the shell while turning.
    vec3 coatRay=normalize(lv+vec3(fine.x,pore,fine.y)*.00145);
    float slope=length(fwidth(r));
    float wideLod=clamp(max(3.23+log2(1.+slope*17.),rimLod+.24)+probeD,2.06,7.68);
    vec3 clearRay=radiance(env(coatRay,wideLod));
    float grazing=pow(1.-nv,5.);
    float skySide=sat(r.y*1.13);
    float openSide=step(.0,r.y)*rectLight(gate-vec2(.39,1.893),vec2(3.791,1.528),.615);
    float skyPanel=step(0.,r.z)*rectLight(hit-vec2(.43,3.221),vec2(3.416,.184),.458+min(.872,slope*4.));
    float arcWidth=.083+min(.095,.51*slope);
    float arc=exp(-square((r.z-.528-.101*r.x)/arcWidth))*skySide;
    // A broad fluorescent return carried by the curved shoulder.
    float returnWidth=.082+min(.146,.64*slope);
    float railLine=exp(-square((r.z-.738+.145*r.x)/returnWidth))*sat(-r.y+.457);
    float beamVis=.267+.733*doorVis;
    float capLight=.371+.629*topVis;
    float rear= smoothstep(.97,1.946,P.x);
    // Controlled light from a long box above the nearest workstation.
    // Its edge is antialiased in the reflected direction, not screen space.
    float flatten=abs(r.z-.496+.101*r.x);
    float streak=exp(-square(flatten/(.043+.63*min(.156,slope))));
    float span=smoothstep(-.82,.83,-r.y)*(.37+.63*sat(.62-r.x));
    vec3 softCards=vec3(.819,.903,1.)*(.385*broad+.386*longbox)*step(0.,r.z)*capLight;
    softCards+=vec3(.81,.909,1.)*soft*(.197+.20*sat(-r.y))*(.75+.25*topVis);
    softCards+=mix(vec3(.966,.843,.689),vec3(1.19,.768,.424),morning)*openSide*.72*beamVis;
    vec3 aerial=(.207+.162*sat(n.z))*irradiance*softVis+.318*sun;
    vec3 albedo=c*(aerial+.11*sat(-n.y)*(.478+.522*flankLight));
    vec3 metallic=mix(c,vec3(.986),grazing*.906);
    vec3 metalRay=mix(probeLight,broadRay,.39)*.705+softCards+.393*warm;
    metalRay=mix(metalRay,vec3(.051,.062,.081)*(.41+.58*ambient),smoothstep(.051,.50,-r.z));
    // Physical separation between the dark flag below the window and the
    // near-neutral return card reflected along the bottom of the doors.
    vec3 bounce=(.72+.28*n.y)*vec3(.078,.095,.121);
    vec3 accent=.51*rail+vec3(.047,.059,.085)*edgelight;
    vec3 sparkle=albedo+metallic*metalRay*(.80+.20*nv);
    float pearl=exp(-square((r.z-.33)/.257));
    sparkle*=1.+(.156+.177*pearl)*fine.g+.089*variance+.053*pore;
    float canopy=exp(-square((P.x-.36*P.y-.11)/1.154));
    float daylightRoll=sat(.19+.591*sat(n.z)+.243*n.y+.269*key-.091*P.x);
    sparkle*=mix(vec3(.492,.59,.741),vec3(1.056,1.059,1.068),daylightRoll);
    sparkle*=.835+.355*beam-.29*canopy*smoothstep(.32,.87,n.z);
    sparkle+=flank*(bounce*sideFlag+vec3(.036,.043,.056)*shoulder);
    sparkle*=1.-.356*seam*flank;
    vec3 coat=(clearRay*.697+highlights*.386+accent+cards*.159);
    coat*=mix(.078,.481,grazing)*(.56+.44*softVis);
    coat+=vec3(.796,.90,1.)*(skyPanel*.125+.203*arc+.125*railLine)*capLight;
    coat+=vec3(.429,.518,.616)*streak*span*(.58+.42*capLight)*(.47+.53*sat(1.-slope*3.1));
    coat+=vec3(.112,.073,.039)*rear*exp(-square((r.z-.162)/.231));
    // A soft break by the lower bumper and behind the swaged side vent.
    lit=(sparkle*baseLight+coat)*access;
    lit+=vec3(.022,.026,.033)*smoothstep(.28,.65,zLocal)*(.425+.575*ambient);
    lit+=flank*flankLight*sideFlag*vec3(.127,.112,.098);
    // A black flag over the back half of the fender and a small return
    // card near the opening give the paint a darker mid-tone at the sill.
    float halfTone=exp(-square((zLocal-.34+.134*P.x)/.176))*smoothstep(-.52,.62,P.x);
    lit*=1.-.313*halfTone*flank;
    float shine=sat(n.z+.19)*(.5+.5*sat(-r.x));
    lit*=1.-.254*shine*pillar;
    float returnCard=exp(-square((P.x+.735-.384*P.y-.317*zLocal)/.411));
    lit+=vec3(.082,.094,.107)*flank*returnCard*daylightRoll*access;
    lit+=vec3(.072,.09,.104)*rear*exp(-square((zLocal-.505)/.047))*access;
    // A cool negative fill behind the camera separates wheel-arch metal
    // from the clear coat. Broad and narrow lobes share one emitter.
    float railRound=abs(r.z-.33+.132*r.x);
    float tracer=1.-smoothstep(.025,.11+.93*featherKey,railRound);
    float starboard=sat(-r.y+.17)*sat(.36+.75*n.z);
    float fill=flank*(.23+.77*sat(-n.y));
    lit*=mix(vec3(1.),vec3(.693,.736,.82),morning*sat(.36+.61*fill));
    vec3 silverLine=vec3(.185,.245,.315)*starboard*tracer;
    lit+=morning*silverLine*access*(1.-.63*flank);
    vec3 amber=vec3(1.,.491,.149);
    float edgeF=sat(.26+.74*sat(1.-nv));
    float roofEdge=pow(edgeKey,3.34)*(.24+.76*Fres);
    float sunprint=pow(highlight,9.)*.46+1.24*crescent;
    lit+=amber*duskLight*access*(sunprint*edgeF+roofEdge*.64);
    float sill=smoothstep(.05,.31,zLocal)*(1.-smoothstep(.334,.71,zLocal));
    lit+=flank*sill*vec3(.078,.036,.016)*morning*(.23+.77*beam);
    float stop=exp(-square((zLocal-.589)/.045))*smoothstep(1.865,2.,P.x);
    lit+=vec3(.122,.003,.0004)*stop*access;
    lit+=task*(.119*keyStrip*keyStrip*vec3(.811,.935,1.)+.153*longbox)*access;
  }
  if(finish==2){
    // Orange-red transfer film sits under the clear polycarbonate shell.
    float fold=sat(.61*n.z+.31*key-.25*n.y+.19);
    lit=c*(.374*irradiance+.224*sun+vec3(.309+.318*fold))*(.537+.463*access);
    lit+=.018*ref+.032*highlights+.088*rail+.064*probeLight;
    float vinylLight=exp(-square((r.z-.396-.138*r.x)/.107));
    lit+=vec3(.126,.108,.092)*vinylLight*sat(.66-r.y)*access;
    lit*=1.-.195*pillar*sat(n.z+.18);
    lit*=.649+.274*ambient+.121*topVis;
    lit*=.64+.47*exp(-square((P.x+.435-.63*P.y)/1.09))+.21*sat(n.z);
    lit*=1.+.064*variance;
    lit+=duskLight*vec3(.777,.291,.063)*crescent*access;
    lit+=task*vec3(.035,.013,.011)*keyStrip;
  }
  if(finish==3 || finish==9){
    vec3 tint=vec3(.0057,.0104,.0163);
    vec3 reflection=probeLight*.76+cards*.46+warm*.54+highlights*.42+rail*.26;
    float horizon=sat(.72*(P.z-rise-.68)+.14-.13*r.y);
    lit=(tint+reflection*(.048+.18*Fres)+vec3(.034,.052,.077)*horizon)*(.76+.24*access);
    if(finish==9){
      float shelf=P.z-rise+.173*P.x-.935+r.x*.246;
      lit+=vec3(.029,.046,.066)*exp(-square(shelf/.16));
      lit+=vec3(.056,.091,.11)*exp(-square((shelf+.165)/.036))*sat(nv);
      float crown=smoothstep(.793,1.089,P.z-rise);
      float bank=exp(-square((P.x-.17-.55*r.x+.13*P.y)/.64));
      lit+=vec3(.091,.136,.192)*crown*bank+vec3(.012,.017,.022)*bank;
    }
    if(!glass){
      // Moulded recess behind the three luminous projectors. A cold
      // return hugs the actual lens rather than a screen-space bloom.
      float along=P.x+1.831;
      vec2 well=vec2((abs(P.y)-.666-.421*along)*8.74,along*6.37);
      float dist=length(well);
      float bevel=exp(-square((dist-.824)/.097));
      float emitter=exp(-square(well.x/.617)-square(well.y/.642));
      float row=abs(fract((well.y+.039*well.x)*2.74+.5)-.5);
      float shaft=1.-smoothstep(.025,.39,row);
      lit=(tint+ref*(.034+.059*Fres))*access;
      lit+=vec3(.154,.292,.419)*(.242*bevel+(.108+.368*shaft)*emitter);
      float rim=exp(-square((well.x+.93*well.y-.32)/.153));
      lit+=vec3(.095,.159,.218)*smoothstep(.421,.94,r.z)*(.112+.448*Fres)*(.8-.46*sat(well.x+.5));
      lit+=vec3(.053,.086,.137)*rim*sat(r.z*.86+.17)*(.21+.76*bevel);
      float window=well.x+.54*well.y-.82*r.x-.35*r.z;
      float streak=exp(-square((window+.27)/.052));
      float ledge=exp(-square((window+.45)/.18));
      float shoulder=smoothstep(.21,.78,dist);
      lit+=vec3(.187,.281,.419)*(.17*ledge+.47*streak)*shoulder;
      lit+=vec3(.118,.159,.212)*shaft*emitter*.213*sat(n.z+.22);
    }
    if(glass){
      float skew=abs(r.z-.3-.082*r.x);
      float polarized=exp(-square(skew/.099))*sat(-r.y+.237);
      lit+=vec3(.034,.044,.059)*polarized*access;
      float tintEdge=smoothstep(.699,1.18,P.z-rise);
      lit*=vec3(.544,.595,.628)*(.50+.71*tintEdge);
      float panel=rectLight(hit-vec2(.88,-2.03),vec2(2.79,.116),.39);
      lit+=vec3(.144,.174,.198)*panel*sat(r.z);
      lit+=vec3(.017,.021,.024)*smoothstep(.38,1.,r.y)*tintEdge;
      // An offset, graduated overhead diffuser is reflected by the glass.
      // Use the smooth direction for the broad lobe; the original mould
      // normals only contribute to narrow highlights at the edges.
      float windshield=finish==9?0.:1.;
      float riseLight=smoothstep(.783,1.11,zLocal);
      float sideSweep=hit.x+.369*hit.y;
      float railA=exp(-square((sideSweep-1.224)/.112));
      float railB=exp(-square((sideSweep-1.478)/.061));
      float diffuser=exp(-square((sideSweep-.67)/1.24));
      float canopyRoll=smoothstep(.03,.776,r.z)*(.42+.58*riseLight);
      float rolloff=exp(-square((r.z-.43+.219*r.x)/.461));
      vec3 blue=vec3(.108,.174,.247);
      lit*=mix(.836,.938,windshield);
      float dividerBeam=smoothstep(-1.1,.88,hit.y+.53);
      lit+=blue*windshield*canopyRoll*(.312*diffuser+.246*dividerBeam*railA+.094*dividerBeam*railB);
      lit+=vec3(.115,.158,.204)*windshield*rolloff*(.097+.528*Fres);
      float glazing=sat(r.y+.18)*sat(.24+.76*riseLight);
      lit+=morning*vec3(.127,.068,.032)*glazing*(.245+.71*Fres+.755*pow(highlight,8.));
      if(finish==9){
        float lower=.821+.018*smoothstep(-.32,.324,P.x)+.084*smoothstep(.28,.977,P.x);
        float feather=smoothstep(.0,.071,zLocal-lower);
        lit*=.44+.56*feather;
        float post=exp(-square((P.x+.102+.42*r.x+.26*zLocal)/.107));
        lit+=vec3(.033,.062,.095)*post*feather*riseLight;
      }
      lit+=blue*task*keyStrip*(.037+.072*riseLight);
    
    }
  }
  if(finish==6){
    // Slick rubber: no road tread. Use a satin worn band and low-contrast
    // radial mould marks. Filter high frequencies for narrow screens.
    float axle=abs(P.x)-1.29;
    vec2 offset=vec2(axle,P.z-.3254);
    float radius=length(offset);
    float across=abs(P.y)-(P.x>0.?.8712:.8342);
    float inWheel=(1.-step(.342,radius))*step(.65,abs(P.y))*(1.-step(.136,abs(across)));
    vec2 ring=vec2(radius,across);
    float between=1.-smoothstep(.058,.117,abs(across));
    float edge=pow(sat(1.-nv),3.26);
    float buff=texture(grainTex,vec2(ring.y*.51,P.z*.029+P.x*.057)).g;
    float belt=inWheel*(1.-abs(n.y))*between;
    float rings=cos(radius*1282.)*(1.-smoothstep(1.35,6.2,fwidth(radius)*1282.));
    float mould=inWheel*abs(n.y)*rings;
    float stipple=1.+.67*fine.r+.228*pore+.128*variance+(.12+.714*(buff-.5))*belt+.093*mould;
    vec3 raw=vec3(.0137,.0142,.0159)*stipple;
    float diffuse=.41+.31*sat(n.z)+.29*key+.25*topVis;
    vec3 satin=vec3(.044,.049,.057)*(.135+.45*soft+.25*sat(n.z)+.371*topVis);
    satin+=vec3(.053,.058,.062)*pow(sat(dot(n,normalize(vec3(-.36,-.55,.80)))),4.);
    satin+=vec3(.058,.07,.084)*edge*(.45+.55*sat(n.z));
    lit=(raw*diffuse+sun*(.046+.143*edge)+satin*(.46+.39*belt+.21*fine.g))*access;
    lit*=mix(.29,1.,smoothstep(.003,.105,P.z));
    lit+=vec3(.0036,.004,.0047)*ambient;
    // Two fine parting lines on the slick, with a very narrow polished
    // shoulder. The flat contact patch remains matte.
    float shoulder=abs(across);
    float fw=max(.0011,fwidth(shoulder));
    float worn=smoothstep(.064,.109,shoulder);
    float master=1.-smoothstep(.00074,.00195+fw,abs(shoulder-.071));
    float swirl=texture(grainTex,vec2(across*.348,P.x*.02+P.z*.018)).g-.5;
    lit*=1.+belt*(.263*swirl+.124*worn-.18*master*(1.-smoothstep(.002,.012,fw)));
    lit+=vec3(.034,.041,.052)*inWheel*worn*Fres*sat(n.z+.29)*access;
    lit+=vec3(.056,.031,.014)*duskLight*edgeKey*edge*access;
    lit+=vec3(.018,.023,.029)*task*keyStrip*keyStrip*access;
  }
  if(finish==10){
    // Moulded white nylon, with a slight lip and a satin dish.
    float cut=length(vec2(abs(P.x)-1.29,P.z-.3254));
    float wheel=(1.-step(.246,cut))*step(.642,abs(P.y));
    float stripe=exp(-square((cut-.225)/.011));
    float inclination=sat(.44+.47*n.z+.369*key);
    float banding=exp(-square((P.z-.469)/.13))*.142;
    float dish=1.-.203*exp(-square((cut-.063)/.028))+.212*stripe;
    float edge=pow(1.-nv,3.);
    vec3 white=c*(.348+.498*inclination+.112*topVis+.241*sun);
    white*=mix(1.,dish*(.619+.244*ambient+banding),wheel);
    white+=vec3(.107,.128,.159)*edge+.027*probeLight+.027*cards;
    float bowl=smoothstep(.194,.236,cut);
    float lip=exp(-square((cut-.227)/.0028));
    white*=1.-.13*wheel*bowl;
    white+=wheel*(lip*vec3(.151,.174,.197)+vec3(.048,.06,.079)*soft);
    lit=white*(.063+.937*access)*(1.+pore*.021);
    lit+=vec3(.091,.051,.025)*wheel*edgeKey*morning*access;
  }
  if(finish==11){
    // A narrower, brushed return for metal. Dark anodised fittings and
    // bright turned fasteners use their own base colour from the model.
    vec2 uv=vec2(P.x+.784*P.y+P.z*.27,P.z+.109*P.y);
    float brushed=texture(grainTex,uv*vec2(.017,.638)).r-.5;
    vec3 pin=radiance(env(lv,max(1.23,rough*10.1+probeD+.211*brushed)));
    vec3 bright=pin*.543+.43*ref+highlights*.344+.41*rail;
    lit=(c*(.216*irradiance+.323*sun)+mix(c,vec3(.833),Fres)*bright+.024*cards)*(.26+.74*access);
    lit*=1.+.14*brushed;
    lit+=vec3(1.,.61,.255)*duskLight*access*(.72*crescent+.106*edgeKey);
    lit+=task*keyStrip*access*(vec3(.156,.197,.264)*(.27+longbox)+.16*edgeKey)*(.31+.69*topVis);
  }
  if(finish==12)lit=(c*(irradiance*.293+.23*sun+.09)+.0142*ref+.015*cards)*access;
  if(finish==13)lit=c*vec3(.53,.604,.694)*(.64+.27*sat(n.z));
  if(finish==14)lit=c*(.54+.39*topVis+.26*sat(n.z))*access;
  if(finish==4)lit+=c*coating.z*1.7;
  if(finish==15)lit=c*1.32+ref*.042;
  if(bench>.5&&finish!=4&&!glass&&finish!=1&&finish!=2&&finish!=11){
    float spot=sat(.51*n.z+.37*n.y-.29*n.x+.27);
    lit*=.811+.58*spot*task;
    lit+=vec3(.034,.047,.061)*task*spot*spot*access*(.52+.73*Fres);
    if(finish==8){
      float bolt=exp(-square((P.x+.329-.39*P.y)/.97));
      lit+=vec3(.058,.069,.077)*bolt*spot*topVis*access;
    }
  }
  if(kit<.5){
    float kicker=exp(-square((P.x-1.13)/1.12))*sat(.14+n.x*.56+n.z*.41)*access;
    lit+=vec3(.134,.03,.004)*kicker*(.13+.87*Fres);
    if(finish==6)lit+=vec3(.027,.031,.038)*pow(sat(n.z),3.)*access*(.29+.71*Fres);
    if(finish==0&&c.b>.7&&metal<.14)lit*=.739+.24*n.z+.069*sat(-P.x+.29);
    // Soft flag near the pit entry and hard sunlight grazing the return edge.
    float spill=exp(-square((P.x+.47-.74*P.y)/1.207));
    float rim=sat(dot(n,normalize(vec3(.29,.829,.55))));
    if(finish!=4 && !glass && finish!=13){
      lit*=mix(vec3(.789,.853,.915),vec3(1.226,1.127,.995),spill*.79);
      lit+=vec3(.487,.354,.225)*access*pow(rim,4.2)*(.124+.876*Fres)*(.18+.82*doorVis);
      lit+=vec3(.084,.111,.151)*access*pow(1.-nv,5.)*sat(n.z+.21);
      float flag=exp(-square((P.x-.59-.18*P.y)/1.06))*sat(.78-.75*n.y)*sat(.91-.87*n.z);
      lit*=mix(vec3(1.),vec3(.693,.738,.831),flag);
      float cleanEdge=pow(sat(dot(n,normalize(vec3(-.231,.44,1.)))),5.);
      lit+=cleanEdge*vec3(.24,.202,.148)*sun*(.33+.67*Fres)*access;
    }
  }
  // The articulated lamp points down across the open drive unit. Shape
  // the curved metal in reflection space, without a halo on black plastic.
  if(bench>.5&&kit<.5&&finish==11){
    vec2 d=P.xy-vec2(.06,-.48);
    float pool=exp(-dot(d*d,vec2(.463,2.858)))*smoothstep(.073,.244,P.z);
    float a=clamp(length(fwidth(r))*.327,.019,.334);
    float rail=exp(-square((r.z-.355+.227*r.x+.069*d.x)/(.077+blend*.21+a)));
    float keyhole=pow(sat(dot(r,normalize(vec3(.28,-.772,.483)))),6.);
    float led=exp(-square((r.y+.46-.108*r.x)/(.118+a)))*sat(.53+r.z);
    float facing=sat(.78*n.z-.652*n.y+.122);
    vec3 cool=vec3(.711,.82,1.)*(rail*.947+led*.446)*(.223+.777*sat(-r.y+.279));
    vec3 bounce=vec3(1.,.69,.463)*(.55*keyhole+.136*facing);
    lit+=pool*(.256+.744*access)*((cool+bounce)*(c+.039)+c*(.145+.389*facing));
  }
  if(studio>.5){
    float studioKey=pow(sat(dot(n,normalize(vec3(-.17,-.68,1.)))),1.28);
    float horizon=exp(-square((r.z-.073)/.048));
    float longbox=exp(-square((r.z-.625-.063*r.y)/.092));
    float gate=exp(-square((r.x+.534)/.166))*smoothstep(.28,.79,r.z);
    float knife=pow(1.-nv,3.1);
    float edge=(.31+.68*sat(r.y+.19))*(.14+.86*sat(n.z+.37));
    if(finish!=4){
      lit*=.27+.61*studioKey+.33*knife;
      if(finish==1){
        lit*=vec3(.736,.781,.826);
        lit+=base*(.105+.174*studioKey)*access;
        lit+=mix(vec3(1.),sqrt(hue),.43)*horizon*edge*.78;
        lit+=vec3(.54,.684,.84)*(longbox*.5+gate*.21)*access;
        lit+=mix(vec3(.66,.803,.968),sqrt(hue),.27)*knife*.48;
      }
      if(finish==2)lit+=hue*(.171+.29*studioKey)*access;
      if(glass)lit+=vec3(.094,.13,.17)*longbox*.61;
      if(finish==6)lit+=vec3(.013,.015,.018)*studioKey;
    }
  }
  vec3 fin=film(lit*.97);
  if(finish==5){
    fin=mix(fin,power(c,.48),.27);
    // Light vinyl contrasts with the darker green and blue color studies.
    if(base.x<.1 && abs(P.y)>.784 && P.x>-.768 && P.x<.242 && P.z>.24 && P.z<.51)
      fin=mix(vec3(.85,.9,.964),sqrt(hue),.54)*(.79+.22*key);
  }
  if(finish==2 && hue.r>hue.b && hue.g<.25)fin*=vec3(1.09,.87,.79);
  if(finish==4 && c.g>.1){
    // The centre of each blade remains neutral. The chamfer returns
    // a blue-white edge so the emitters stay distinct at wheel height.
    float grooves=P.x*344.+abs(P.y)*84.;
    float prism=cos(grooves)*(1.-smoothstep(1.69,4.46,fwidth(grooves)));
    float reflection=exp(-square((r.y+.57*r.x+.1)/.136));
    fin*=vec3(.876,.951,1.026)*(.985+.069*prism);
    fin+=vec3(.115,.094,.041)*reflection;
  }
  if(finish==4 && c.g<.1){
    float band=.591+.003*square(P.y/.883)-.013*pow(abs(P.y)/.883,6.);
    float core=exp(-square((P.z-rise-band)/.0075))*smoothstep(1.68,1.88,P.x);
    float optic=abs(P.y)/.885;
    float plasma=1.-smoothstep(.003,.013,abs(zLocal-band));
    float filaments=.5+.5*cos(P.y*282.)*(1.-smoothstep(1.3,4.5,fwidth(P.y)*282.));
    float atEnd=smoothstep(.48,.714,optic);
    fin=vec3(fin.r*1.03,fin.g*.287,fin.b*.357)+core*vec3(.17,.25,.112);
    if(c.r<.60){
       fin*=.726+.271*plasma+.313*atEnd*filaments;
       fin+=vec3(.207,.022,.009)*atEnd*filaments;
       fin+=vec3(.154,.086,.074)*smoothstep(.5,.93,r.z)*sat(n.z+.371);
    }else fin+=vec3(.192,.216,.113)*max(.36,plasma);
  }
  if(finish==5 && P.x>1.856 && abs(P.y)<.883 && kit<.5){
    float ripple=exp(-square((zLocal-.59)/.032));
    fin+=vec3(.215,.003,.0004)*ripple;
  }
  color=vec4(fin+grain()*.007,opacity);
}
