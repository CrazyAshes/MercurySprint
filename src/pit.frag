#version 300 es
precision highp float;
// @lighting
uniform vec2 pixelScale;
uniform highp int tableTop;
vec2 ndc;
out vec4 color;
uniform sampler2D reflection,wearMap,contactMap;
uniform vec4 kitPosition;
uniform vec2 driverPosition;
uniform vec3 kitShadow;
uniform vec2 mirrorSize;
uniform float bench,control,wallMix,geometryWall;
uniform sampler2D wallProbe;
uniform float cover;
float boxd(vec2 p,vec2 a){
    vec2 q=abs(p)-a;
    return length(max(q,0.))+min(max(q.x,q.y),0.);
}
float band(float u,float width,float aa){
    return 1.-smoothstep(width-aa,width+aa,abs(u));
}
float stripe(float value,float thickness){
    float aa=clamp(fwidth(value),.0006,.175);
    return band(value,thickness,aa);
}
// Atlas layout is generated from the same GLB by model/footprint.py.
// Diffuse occlusion and open-door shadow are kept separate: other light
// sources still illuminate the floor where the door is in shadow.
vec2 castKit(vec2 xy, float row, float lod){
    vec2 st=(xy+vec2(.56,.97))/vec2(4.7,5.12)+.5;
    float edge=1.-smoothstep(.407,.499,max(abs(st.x-.5),abs(st.y-.5)));
    vec2 uv=(clamp(st,.034,.966)+vec2(2.,row))/3.;
    return edge*textureLod(contactMap,uv,clamp(lod-.36,0.,3.65)).rg;
}
vec2 deckShadow(vec2 p){
    vec2 local=vec2(abs(p.x)-1.29,abs(p.y)-(p.x>0.?.8712:.8342));
    float patchD=boxd(local,vec2(.043,.099));
    float contact=(1.-smoothstep(-.004,.043,patchD))*.994;
    float rubberReturn=exp(-square(max(.0,boxd(local,vec2(.083,.104)))/.082));
    contact=max(contact,.52*rubberReturn);
    float edge=boxd(p+vec2(.034,0),mix(vec2(1.556,.48),vec2(1.969,.841),cover));
    float ambient=.0, occluded=.0, kits=.0;
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    float lod=clamp(log2(max(.01,footprint*76.8)),.0,4.12);
    vec2 radio=p-vec2(5.61,.104)-kitPosition.xy;
    vec2 spares=p-vec2(-.574,3.23)-kitPosition.zw;
    vec2 drivers=p-vec2(-3.27,.097)-driverPosition;
    if(textureSize(contactMap,0).x>1){
      vec2 st=(p+vec2(.0,1.80))/7.2+.5;
      float keep=1.-smoothstep(.441,.499,max(abs(st.x-.5),abs(st.y-.5)));
      vec3 atlas=textureLod(contactMap,clamp(st,.027,.973)*vec2(2./3.,1.),lod).rgb*keep;
      ambient=mix(atlas.b,atlas.r,cover);
      occluded=atlas.g*cover;
      if(bench<.5 && studio<.5){
        vec2 k=kitShadow.x*castKit(radio,0.,lod)+kitShadow.y*castKit(spares,1.,lod)
             +kitShadow.z*castKit(drivers,2.,lod);
        kits=sat(k.x*1.69);
        occluded=sat(occluded+k.y*.75);
      }
    }else{
      // The interactive version also works without the optional light data.
      ambient=.86*(1.-smoothstep(-.127,.299,edge))+.46*(1.-smoothstep(.0,.184,patchD));
      occluded=cover*(1.-smoothstep(-.13,.34,boxd(p+vec2(.19,.34),vec2(1.91,.818))));
      kits=kitShadow.x*exp(-square(length(radio)/.66))+kitShadow.y*exp(-square(length(spares)/.77))
        +kitShadow.z*exp(-square(length(drivers)/.74));
    }
    if(bench>.5){
      // A rotated strip in the original texture holds the cast shadow of
      // the caliper, magnetic tray, two hex tools and exposed running gear.
      // Keep the transmitter separate: it can leave the inspection shot.
      vec2 st=p.yx/vec2(4.18,7.14)+.5;
      if(textureSize(contactMap,0).x>1){
        float taps=clamp(lod-.29,0.,3.4);
        vec2 uv=vec2((st.x+2.)/3.,st.y);
        float matShadow=textureLod(contactMap,uv,taps).b;
        kits=matShadow*.79;
        ambient*=.80;
      }else{
        float tray=boxd(p+vec2(1.388,1.414),vec2(.487,.236));
        float tray2=boxd(p-vec2(-2.695,.34),vec2(.381,.316));
        vec2 tools=vec2(boxd(p-vec2(.283,-1.517),vec2(.814,.027)),
                        boxd(p-vec2(.47,-1.291),vec2(.82,.027)));
        float caliper=boxd(p-vec2(-.49,1.53),vec2(1.14,.074));
        float d=min(min(min(tray,tray2),min(tools.x,tools.y)),caliper);
        kits=.81*exp(-square(max(d,.0)/.087))+.14*exp(-square(max(d,.0)/.28));
      }
      float joyst=boxd(p-vec2(2.69,.404),vec2(.52,.199));
      joyst=min(joyst,boxd(p-vec2(2.642,-.25),vec2(.155,.472)));
      joyst=min(joyst,boxd(p-vec2(2.694,-.658),vec2(.445,.091)));
      kits+=.849*control*exp(-square(max(joyst,.0)/.096));
    }
    float indirect=exp(-max(.0,edge)*2.84);
    float shortShadow=1.-sat(max(ambient*1.04,contact));
    float ambientLight=shortShadow*(1.-.273*indirect)*(1.-.965*sat(kits));
    return vec2(ambientLight,occluded);
}
vec3 deck(vec2 p, vec3 d){
    vec2 uv=ndc*.5+.5;
    vec3 fine=texture(grainTex,p*.86).rgb-.5;
    vec3 aggregate=texture(grainTex,p*.156).rgb-.5;
    float scale=texture(grainTex,p*.033).g;
    vec3 padMap=texture(wearMap,vec2(.149,.136)*p+vec2(.426,.641)).rgb;
    vec3 rubbed=texture(wearMap,vec2(p.x*.162+p.y*.41,p.x*.35-p.y*.17)-.18).rgb;
    float soot=padMap.b+.18*rubbed.b;
    float mineral=padMap.r-.5+.27*(rubbed.r-.5);
    float hair=padMap.g+.36*rubbed.g;
    vec2 a=abs(p);
    float nv=abs(d.z);
    float dust=aggregate.x*.089+aggregate.y*.069+fine.x*.101+fine.b*.022+scale*.098;
    float focusMark=.0;
    vec2 joint=abs(fract(p/vec2(3.8,3.25)+.5)-.5);
    vec2 seams=vec2(.5)-joint;
    float grout=max(stripe(seams.x,.0011),stripe(seams.y,.0012));
    float rim=max(stripe(seams.x-.0016,.00065),stripe(seams.y-.0017,.00062));
    float pad=stripe(a.y-1.972,.045)*smoothstep(1.8,2.92,a.x);
    float stop=stripe(a.x-2.677,.031)*band(a.y-1.28,.39,.005);
    float detail=stripe(a.y-1.875,.009)*smoothstep(1.79,2.88,a.x);
    vec3 pigment=vec3(.274,.299,.332);
    pigment*=1.+dust-grout*.42+rim*.14;
    // Moulded bench mat with a softly rounded recess and perimeter divisions.
    float boundary=boxd(p,vec2(2.834,1.754))-.139;
    float inner=1.-smoothstep(-.06,.0,boundary);
    float rib=stripe(boundary+.032,.012)+.39*stripe(boundary+.076,.006);
    pigment*=1.-.176*inner-.56*rib+.58*stripe(boundary-.007,.006);
    float zone=band(a.y-1.73,.056,.004)*band(a.x,2.638,.003);
    float marks=stripe(fract(p.x*12.5+.5)-.5,.041);
    marks*=smoothstep(1.721,1.81,a.y)+.63*stripe(fract(p.x*2.5+.5)-.5,.062);
    pigment+=zone*marks*.544;
    float rail=band(a.x-2.81,.031,.002)*stripe(fract(p.y*10.+.5)-.5,.046);
    pigment+=rail*band(a.y,.914,.01)*.29;
    float drain=abs(a.x-3.64);
    float scuff=exp(-square((a.y-.81)/.193))*(.52+texture(grainTex,p*vec2(.021,.846)).r);
    pigment*=1.-scuff*(.082+.067*aggregate.y);
    float guides=max(stop,pad)*sat(.93+fine.x*.53);
    pigment=mix(pigment,vec3(.881,.231,.064),guides);
    pigment=mix(pigment,vec3(.7,.745,.8),detail*.48);
    float channel=stripe(drain,.089);
    float holes=stripe(fract(p.y*19.)-.5,.24)*(1.-stripe(drain-.071,.018));
    pigment=mix(pigment,vec3(.242,.277,.307)*(.76+stripe(drain-.082,.007)-holes*.542),channel);
    // A dark cutting mat lines the second work surface. Grid markings are
    // attached to the ground plane, and fade before they alias at grazing angles.
    if(bench>.5){
      vec2 cell=p*4.;
      vec2 size=fwidth(cell);
      vec2 ds=abs(fract(cell+.5)-.5)/max(size,vec2(.0001));
      float grid=exp(-square(min(ds.x,ds.y)))*(1.-smoothstep(.12,.78,max(size.x,size.y)));
      vec2 ticks=p*2.;
      vec2 point=abs(fract(ticks+.5)-.5);
      float dots=(1.-smoothstep(.009,.025+min(.04,fwidth(ticks.x)),length(point)))*smoothstep(.06,.43,nv);
      pigment=mix(pigment,vec3(.135,.166,.192)*(1.+dust),inner*.96);
      // The mat is engraved at two scales. The long marks only appear
      // when the camera can resolve them, including at a grazing angle.
      vec2 axes=abs(fract(p+.5)-.5)/max(.0001*vec2(1.),fwidth(p));
      float indexLine=exp(-square(min(axes.x,axes.y)));
      float read=smoothstep(.012,.137,nv);
      focusMark=inner*read*(grid*.068+indexLine*.043+.246*dots)*(1.+.29*aggregate.b);

      float border=stripe(boundary+.126,.004)+.46*stripe(boundary+.155,.002);
      focusMark+=.13*border;
      

      pigment+=.51*stripe(boundary+.13,.008)*vec3(1.,.27,.06);
      pigment*=.81+.19*inner;
    }
    if(bench<.5){
      // Pit apron. A split lacquer stripe along the rolled edge carries
      // the team colour off-axis; fine print disappears in foreshortening.
      float matte=sat(.849+mineral*.457-.47*soot+.138*aggregate.x);
      float keep=smoothstep(.011,.108,nv);
      float yellow=stripe(a.y-2.153,.021)*(1.-smoothstep(1.35,2.05,a.x));
      float rubber=exp(-square((a.y-.839)/.149))*(1.+mineral*1.28);
      pigment*=1.-rubber*.214;
      float guides=stripe(boundary-.035,.006)*(1.-.35*step(2.8,a.x));
      pigment=mix(pigment,vec3(.849,.317,.076),(.75*yellow+.56*guides)*matte*keep);
    }
    float pool=1.04-.45*smoothstep(1.58,6.88,length(p*vec2(.82,1.)));
    pool+=.265*exp(-square(p.x/3.86))*smoothstep(.83,4.6,p.y);
    vec2 irregular=(fine.xy*.0027+aggregate.xy*.0058+vec2(mineral,rubbed.r-.5)*.0042);
    irregular*=.68+.68*smoothstep(.14,1.63,abs(length(p)-.866));
    vec3 ray=normalize(vec3(d.xy,-d.z)+vec3(irregular,.0));
    vec3 wall=rayBox(vec3(p,.003),ray);
    vec3 backdrop=env(probe(wall),4.13+aggregate.y*.43);
    vec2 shadow=deckShadow(p);
    float mirror=sat(.628-nv*.71+.053*aggregate.x);
    float crossBeam=p.x-.429*p.y+.977;
    float window=band(crossBeam,2.32,.65)*smoothstep(-5.11,3.41,p.y);
    float daylight=1.-shadow.y*.951;
    float jamb=1.-.781*band(crossBeam-.741,.153,.21)-.39*band(crossBeam+1.522,.081,.114);
    float strip=exp(-square((crossBeam+1.057)/.184))*smoothstep(-3.56,.84,p.y);
    float kick=exp(-square((p.x+.66)/1.66)-square((p.y+2.01)/1.147));
    float specMask=clamp(1.+mineral*.919-.51*soot,.32,1.36);
    mirror*=.831+.171*specMask;
    vec3 deckColor=pool*(pigment*.457+backdrop*(.194+mirror*.406)*specMask);
    if(bench<.5){
        deckColor*=vec3(.704,.841,.923)*(1.-.342*shadow.y);
        vec3 bright=vec3(.539,.414,.311)*jamb*window+vec3(.279,.218,.166)*strip;
        float glint=exp(-square((crossBeam-.42)/.91))*smoothstep(-3.,1.,p.y)*.41;
        deckColor+=(bright+glint*vec3(.329,.213,.145))*daylight*(.33+.64*specMask);
        deckColor+=kick*vec3(.073,.108,.151);
        // The angled glass door casts one secondary, narrower wash across
        // the outside of the bay. Keep the section under the tyres diffuse.
        float rim=exp(-square((crossBeam+1.133)/.615))*smoothstep(-4.08,-.19,p.y);
        deckColor+=rim*daylight*vec3(.069,.077,.085)*specMask;
        deckColor+=vec3(.065,.114,.164)*exp(-square((p.x-3.1)/2.2)-square((p.y-2.58)/2.19));
        // The gate uprights break the raking key at world-space coordinates.
        // A polished strip in the lane carries a narrow return under the axle.
        float incline=crossBeam+mineral*.064+.05*aggregate.x;
        float shaft=exp(-square((incline-.214)/.608));
        float slit=exp(-square((incline+.167)/.078));
        float ready=daylight*(1.-.79*shadow.y)*specMask;
        float reach=smoothstep(-5.18,.44,p.y)*(1.-smoothstep(5.1,8.81,p.y));
        deckColor+=vec3(1.,.602,.299)*(shaft*.31+.124*slit)*ready*reach;
        float falloff=exp(-square((p.x+2.46)/1.87)-square((p.y+1.65)/1.896));
        deckColor+=vec3(.036,.061,.078)*falloff*specMask;
        float seam=exp(-square((incline+1.88)/.173))*reach;
        deckColor*=1.-.42*seam;
        // Blue-black side walls, with a roll-off across the bright side of
        // the floor. Leave room in the highlights for the reflected lamps.
        vec3 brightEnd=max(deckColor-.568,vec3(.0));
        deckColor=deckColor-brightEnd+brightEnd/(1.+brightEnd*2.51);
        deckColor*=.71+.29*(1.-smoothstep(3.8,9.91,length(p)));
        // Narrow sun return at the gate, stretched along the direction of
        // view by the satin surface. It stays in the reflection of the door.
        float gate=smoothstep(8.45,9.81,wall.y);
        float dist=wall.x-2.853+irregular.x*15.;
        float breakUp=.65+.42*specMask+aggregate.z*.439;
        float glintGate=exp(-square(dist/.474)-square((wall.z-1.758)/1.229));
        float shine=exp(-square(dist/1.46)-square((wall.z-1.758)/1.778));
        deckColor+=vec3(.399,.213,.096)*gate*breakUp*(glintGate+.54*shine)*(.53+.47*daylight);
    }
    if(bench>.5){
        // Cool light grazes the pad from the overhead work lamp. The edge
        // return comes from the small amber lamp on the peg board.
        float boxLamp=exp(-square((p.x+.652-.216*p.y)/2.394)-square((p.y+.41)/2.186));
        float edgeWarm=exp(-square((p.x+1.79+.421*p.y)/1.32)-square((p.y-.44)/1.83));
        float tableEdge=smoothstep(1.765,1.892,abs(p.y));
        float chamfer=boxd(p,vec2(3.12,1.673))-.163;
        vec2 span=max(fwidth(p),vec2(.00001));
        float airy=1.-smoothstep(.066,.186,max(span.x,span.y));
        // Anti-aliased moulded ruler, in model coordinates. Differentiate
        // the unwrapped distance to keep a stable width through every turn.
        float scaleDist=abs(fract(p.x*10.+.5)-.5);
        float minor=1.-smoothstep(.009,.024+span.x*9.8,scaleDist);
        float major=1.-smoothstep(.01,.035+span.x*2.088,abs(fract(p.x*2.+.5)-.5));
        float mid=1.-smoothstep(.003,.008+span.x,abs(fract(p.x+.5)-.5));
        float notch=smoothstep(1.62-.061*mid-.031*major,1.645-.062*mid-.031*major,a.y);
        float numbers=max(.58*minor,major)*notch*(1.-smoothstep(1.71,1.721,a.y))*airy;
        numbers*=1.-smoothstep(2.741,2.768,a.x);
        float bar=band(a.y-1.713,.0029,.002+span.y*.477)*(1.-smoothstep(2.739,2.769,a.x));
        float seam=band(chamfer+.038,.007,.002+span.y*.372);
        float rim=band(chamfer+.002,.006,.002+span.y*.372);
        vec3 rubber=vec3(.116,.155,.184)*(.705+.987*boxLamp)*(1.+dust*.81+mineral*.29);
        // Textile beneath a matt rubber layer. Both lobes follow the real
        // reflection vector; the working surface stays softer than epoxy.
        vec2 thread=p*vec2(432.,487.);
        vec2 resolve=1.-smoothstep(vec2(1.21),vec2(4.2),fwidth(thread));
        rubber*=1.+.043*dot(resolve,sin(thread));
        vec2 lamp=p+d.xy*(3.54/max(.042,nv));
        float skylight=exp(-square((lamp.y-1.86)/1.38)-square((lamp.x+.419)/4.71));
        float grazing=pow(1.-nv,2.);
        float edgeLine=exp(-square((a.y-1.5)/.564)-square(p.x/2.193));
        rubber+=vec3(.039,.059,.087)*grazing*edgeLine+.142*skylight*vec3(.68,.841,.968);
        rubber+=vec3(.138,.063,.014)*edgeWarm;
        deckColor=mix(deckColor,rubber,.871);
        deckColor+=focusMark*vec3(.641,.807,.909)*(.45+.84*boxLamp);
        deckColor+=vec3(.441,.504,.562)*(.68*bar+.954*numbers)*(.71+.349*boxLamp);
        deckColor*=1.-.366*rim-.43*tableEdge;
        deckColor+=vec3(.209,.064,.021)*seam;
        deckColor+=vec3(.036,.033,.027)*exp(-square((p.x-1.62)/1.81)-square((p.y-1.164)/.931));
    }
    float along=exp(-square((a.y-1.2)/.325))*exp(-square((p.x-1.33)/1.6));
    deckColor+=vec3(.103,.024,.004)*along*cover;
    deckColor+=vec3(.072,.009,.001)*exp(-square((p.x-2.08)/.964)-square((a.y-.614)/.365))*cover;
    // Reflected practicals grazing the mat, paired highlights at the front
    // and a broader orange wash behind the tail. They recede as the shell lifts.
    float axial=exp(-square((a.y-.577)/(.146+.22*max(0.,-p.x-1.98))));
    float head=exp(-square((p.x+2.35)/.85))*smoothstep(1.81,2.64,-p.x);
    float tail=exp(-square((p.x-2.33)/1.05))*smoothstep(1.75,2.37,p.x);
    deckColor+=cover*(1.-.76*bench)*(axial*head*vec3(.155,.193,.219)+tail*(.64+axial)*vec3(.263,.027,.002));
    float under=boxd(a,vec2(1.984,.85));
    vec2 pix=(uv+irregular+vec2(0.,fine.b*.0013));
    float blur=clamp(1.01+.74*log2(max(1.,mirrorSize.x*.00079))+smoothstep(.015,1.2,under)*2.06+aggregate.y*.67,0.,5.23);
    // Clean contact reflection at the tire, diffusing with distance across
    // the irregular epoxy finish. All scratches stay in local world space.
    float contactPoint=length(max(abs(vec2(abs(p.x)-1.29,abs(p.y)-.853))-vec2(.055,.103),vec2(.0)));
    float contactZone=exp(-square(contactPoint/.16));
    blur=clamp(blur+.313-.786*contactZone+mineral*1.36+soot*1.26,0.,5.76);
    vec4 reflected=textureLod(reflection,pix,blur);
    vec4 bounce=textureLod(reflection,pix+irregular*1.73,blur+1.19);
    reflected=mix(reflected,bounce,.45);
    deckColor=deckColor*(1.-reflected.a*(.32+mirror*.321))
      +reflected.rgb*(.137+.359*mirror+.112*contactZone)*(1.-bench*.602);
    if(bench<.5){
      // A coloured return is only bright if a lit surface is actually
      // visible in the mirror. The mask disappears with the car shell.
      float returnRed=max(0.,reflected.r-reflected.g*1.29);
      float returnWhite=max(0.,min(reflected.g,reflected.b)-.32*reflected.a);
      deckColor+=cover*(vec3(.203,.043,.008)*returnRed+vec3(.101,.127,.143)*returnWhite)*(.61+.76*mirror)*specMask;
    }
    deckColor*=1.+mineral*.225-.24*soot;
    deckColor+=vec3(.36,.404,.438)*hair*(.573+.36*window)*(1.-.48*bench);
    deckColor+=vec3(.018,.019,.024)*aggregate.y;
    return deckColor*(.036+.964*pow(sat(shadow.x),.836));
}
// A second, seamless light stage. The cyclorama is lit by broad color
// washes and two narrow strips. The mirror still uses the true camera ray.
vec3 cyclorama(vec3 d){
    float sx=ndc.x;
    vec3 accent=power(hue,.54);
    vec3 paint=power(base,.64);
    float haze=exp(-square((d.z+.027)/.137)-square((sx+.29)/.93));
    float lip=exp(-square((d.z+.026)/.016));
    float flag=exp(-square((sx-.69)/.47));
    float ribbon=exp(-square((sx+.698+.23*d.z)/.107));
    vec3 wall=vec3(.011,.014,.021)+haze*(paint*.286+vec3(.018,.028,.034));
    wall+=accent*flag*(.085*haze+.037*lip);
    wall+=vec3(.041,.05,.056)*haze*ribbon;
    float gap=max(.0001,-d.z);
    vec2 p=eye.xy+d.xy*(eye.z/gap);
    if(d.z>-.0001||length(p)>26.)return wall;
    vec3 wear=texture(wearMap,p*vec2(.104,.136)+vec2(.624,.212)).rgb;
    vec2 grainXY=texture(grainTex,p*.481).xy-.5;
    float spot=exp(-square(p.x/2.48)-square(p.y/1.62));
    float falloff=1.-smoothstep(3.2,10.2,length(p));
    float side=exp(-square((p.y+1.26)/.75)-square((p.x-.739)/2.71));
    float nose=exp(-square((p.x+2.36)/.95)-square(abs(p.y)/1.08));
    vec3 floorLight=vec3(.028,.029,.037)+vec3(.13,.152,.175)*spot;
    floorLight+=vec3(.134,.144,.156)*nose+paint*(.323*side);
    floorLight+=accent*(.142*exp(-square((p.x-1.86)/1.41)-square((p.y+.41)/1.26)));
    vec2 shadow=deckShadow(p);
    floorLight*=.81+wear.r*.38+wear.g*.13+grainXY.x*.051;
    float blur=1.7+1.98*smoothstep(1.,3.3,length(p))+wear.r*.86;
    vec4 under=textureLod(reflection,ndc*.5+.5+.0019*grainXY,blur);
    float fresnel=.28+.59*(1.-sat(-d.z));
    floorLight=floorLight*(1.-.57*under.a)+under.rgb*(.345*fresnel);
    floorLight*=.042+.958*pow(sat(shadow.x),.816);
    return mix(wall,floorLight,falloff);
}
// The far bench is a local Cycles bake. Reproject each ray onto the
// storage wall, floor or ceiling before sampling. Camera translation is
// limited to the work area, far from the storage and light fixtures.
vec3 benchWall(vec3 d){
    vec3 h=vec3(14.,11.,7.84);
    vec3 e=vec3(eye.xy*.805,6.683+.764*eye.z);
    vec3 safe=mix(d,vec3(.000001),lessThan(abs(d),vec3(.000001)));
    vec3 t=(sign(safe)*h-(e-vec3(0.,0.,h.z)))/safe;
    vec3 hit=e+min(min(t.x,t.y),t.z)*d;
    vec3 ray=normalize(hit-vec3(0.,0.,6.8));
    vec2 uv=polar(ray);
    float defocus=.055+.237*smoothstep(2.9,7.,abs(hit.z-7.));
    vec3 wide=textureLod(wallProbe,uv,defocus).rgb;
    vec3 spill=textureLod(wallProbe,uv,defocus+1.88).rgb;
    vec3 light=textureLod(wallProbe,uv,defocus+.66).rgb;
    vec3 panels=.847*wide+.128*light+.025*spill;
    vec3 bloom=max(vec3(0.),spill-.425)*.336;
    float floorLift=smoothstep(-.69,.057,d.z);
    float mask=(.63+.161*floorLift)*(.88+.12*smoothstep(.0,2.68,abs(hit.z-7.65)));
    vec3 graded=power(panels,.917)*vec3(.976,.99,1.04)*mask;
    return graded+vec3(.017,.021,.027)+bloom*mask;
}
void main(){
    ndc=gl_FragCoord.xy*pixelScale-1.;
    vec3 d=normalize(axes*vec3((ndc-shift)/zoom,1.));
    vec3 wall=rayBox(eye,d);
    vec3 outc;
    if(studio>.5){
        vec3 studioColor=cyclorama(d);
        float vignette=smoothstep(.26,1.37,length(ndc*vec2(.929,.907)));
        color=vec4(studioColor*(1.-.77*vignette)+grain()*.009,1.);
        return;
    }
    if(bench>.5){
        if(tableTop==1){
            vec2 p=eye.xy+d.xy*(eye.z/max(.0001,-d.z));
            outc=deck(p,d);
        }else if(geometryWall>.5){
            outc=vec3(.033,.048,.068);
        }else{
            // A raised bench, with the surrounding pit seen well below the tabletop.
            vec3 wallLab=rayBox(vec3(eye.xy*.46,1.678+.39*eye.z),d);
            vec3 dir=probe(wallLab);
            float tone=.253+.239*smoothstep(-.32,.274,d.z);
            outc=(env(dir,3.02)*.77+env(dir,4.85)*.23)*tone;
            outc*=vec3(.782,.889,1.);
            outc+=vec3(.009,.014,.023);
            if(wallMix>0.)outc=mix(outc,benchWall(d),wallMix);
        }
    }else if(wall.z<.0001 && d.z<0.){
        outc=deck(wall.xy,d);
    }else if(geometryWall>.5){
        vec3 sun=normalize(vec3(9.18,31.8,3.799)-eye);
        float h=length(sun-d);
        float dusk=smoothstep(.019,.29,d.z);
        vec3 farRay=eye+d*((31.92-eye.y)/max(.03,d.y));
        vec2 cloud=farRay.xz*vec2(.00141,.0088);
        float trace=texture(grainTex,cloud).g-.5;
        float wisp=texture(grainTex,cloud*3.207+.00021*trace).b-.5;
        float frost=texture(grainTex,cloud*7.31).g-.5;
        float vapour=smoothstep(-.16,.41,trace+.42*wisp+.217*frost);
        float low=1.-smoothstep(.062,.37,d.z);
        outc=mix(vec3(.974,.774,.572),vec3(.358,.541,.749),dusk);
        outc+=vec3(.049,.036,.019)*vapour*low-vec3(.034,.027,.022)*(1.-vapour)*(1.-low);
        outc+=vec3(.123,.074,.019)*exp(-square((farRay.z-3.3)/.734));
        outc+=vec3(.165,.174,.19)*(.154/(.154+square(h)*9.));
        outc+=vec3(.483,.331,.216)*(.000266/(.000266+square(h)));
        outc=mix(outc,vec3(1.5,1.47,1.395),1.-smoothstep(.0065,.0085,h));
        if(d.y<.048||d.z<-.21)outc=vec3(.041,.052,.064);
    }else{
        float distanceToWall=length(wall-eye);
        float blur=.035+.094*smoothstep(10.,21.,distanceToWall);
        vec3 dir=probe(wall);
        vec3 lens=env(dir,blur);
        vec3 glow=env(dir,blur+2.72);
        vec3 spill=env(dir,blur+4.);
        float vertical=smoothstep(.01,.25,wall.z);
        // The distance haze and the luminous threshold are tied to the
        // geometry outside the opening. Keep dark cabinets as negative fill.
        float door=smoothstep(8.12,9.81,wall.y);
        float gate=door*(1.-smoothstep(4.19,4.65,abs(wall.x)));
        float clear=gate*(1.-smoothstep(3.43,3.89,wall.z));
        vec2 fromSun=(wall.xz-vec2(2.853,1.758))*vec2(.819,1.);
        float aperture=clear*exp(-dot(fromSun,fromSun)*.412);
        float source=clear*exp(-dot(fromSun,fromSun)*39.);
        float horizon=exp(-square((wall.z-1.601)/1.08));
        vec3 skylight=mix(lens,glow,.041+.047*smoothstep(8.,19.,distanceToWall));
        vec3 bulb=max(vec3(0.),glow-.332);
        outc=skylight*(.62+.18*vertical)+bulb*bulb*.467+spill*spill*.153;
        outc*=mix(vec3(.773,.879,1.023),vec3(.968,1.,1.),sat(lens.g*1.61));
        outc+=vec3(.009,.019,.028)*smoothstep(8.,20.,distanceToWall);
        outc*=.57+.43*vertical;
        outc=pow(max(vec3(.0),outc),vec3(1.082,1.025,1.016));
        // Cool shadow, warm sunlight. A soft, very local flare never sits
        // over the model: this pass is rendered behind every opaque part.
        outc=mix(outc,outc*vec3(1.091,.958,.762)+vec3(.043,.038,.021),clear);
        outc+=vec3(.214,.104,.038)*aperture+vec3(2.02,1.23,.671)*source;
        outc+=vec3(.197,.113,.041)*gate*horizon*max(0.,1.-abs(wall.x-3.248)*.28);
        float lampPower=max(.0,glow.r-glow.b*.77-.114);
        outc+=vec3(.37,.166,.064)*lampPower*(1.-gate);
        outc+=vec3(.016,.021,.031)*smoothstep(5.,16.,distanceToWall);
        outc=max(vec3(.0),(outc-.057)*1.136+.026);
        vec3 hot=max(vec3(0.),outc-.679);
        outc=min(outc,vec3(.679))+.318*(1.-exp(-hot*3.14));
    }
    if(bench>.5)outc*=mix(vec3(.80,.86,.913),vec3(.94,.96,1.),1.-smoothstep(-.35,.035,d.z));
    float corner=smoothstep(.35,1.47,length(ndc*vec2(.859,1.04)));
    outc*=1.-.41*corner;
    outc=pow(max(vec3(.0),outc),vec3(1.075));
    color=vec4(outc+grain()*.013,1.);
}
