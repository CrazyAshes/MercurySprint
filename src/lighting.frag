// Shared optical model. The Cycles panorama is centred on a probe at z=.84.
const float PI=3.14159265359;
uniform sampler2D environment,grainTex;
uniform mat3 axes;
uniform vec3 eye;
uniform vec2 zoom,shift;
uniform float pass;
uniform float studio;
uniform vec3 hue,base;
float sat(float x){return clamp(x,0.,1.);}
float square(float a){return a*a;}
vec3 power(vec3 v,float a){return pow(max(v,vec3(0.)),vec3(a));}
vec2 polar(vec3 dir){
  return vec2(.5+atan(dir.x,dir.y)/(2.*PI),.5-asin(clamp(dir.z,-.99999,.99999))/PI);
}
vec3 rayBox(vec3 point,vec3 dir){
  vec3 h=vec3(11.82,9.88,2.855);
  vec3 safe=mix(dir,vec3(1e-6),lessThan(abs(dir),vec3(1e-6)));
  vec3 side=(sign(safe)*h-(point-vec3(0.,0.,2.855)))/safe;
  return point+dir*min(side.x,min(side.y,side.z));
}
vec3 probe(vec3 p){return normalize(p-vec3(.0,.0,.84));}
vec3 env(vec3 dir,float lod){
  return textureLod(environment,polar(dir),lod).rgb;
}
vec3 radiance(vec3 L){
  return L*L*(.79+3.37*L*L*L*L*L*L);
}
float grain(){
  return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
}
vec3 film(vec3 L){
  L=max(L,vec3(.0));
  L=L*(2.45*L+.102)/(L*(2.16*L+.68)+.219);
  L=power(L, .485);
  L=mix(vec3(dot(L,vec3(.21,.72,.07))),L,1.055);
  return clamp(L,0.,1.);
}
