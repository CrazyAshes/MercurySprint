#version 300 es
precision highp float;
layout(location=0) in vec3 xyz;
layout(location=1) in vec4 normalOcc;
layout(location=2) in vec4 tint;
layout(location=3) in vec2 finish;
layout(location=4) in vec2 texel;
uniform mat3 axes;
uniform vec3 eye;
uniform vec2 zoom,shift;
uniform float bench;
out vec3 P;
out vec2 uv;
out vec4 N;
flat out vec4 mat;
flat out vec3 spec;
out vec3 delta;
void main(){
    uv=texel;
    P=xyz/1024.;
    vec3 origin=bench>.5?vec3(eye.xy*.805,6.683+.764*eye.z):eye;
    delta=P-origin;
    vec3 q=delta*axes;
    // The workshop eye uses 0.805 room units per table unit. Map its
    // projection to the same physical depth instead of squeezing the
    // cabinets, metal badges and bottle sleeves into a narrow depth band.
    float unitScale=mix(1.,.805,bench);
    gl_Position=vec4(q.xy*zoom+shift*q.z,1.006689*q.z-.401338*unitScale,q.z);
    N=normalOcc;
    mat=vec4(tint.rgb/255.,floor(tint.w/16.));
    spec=vec3(mod(tint.w,16.)/15.,finish.x/255.,finish.y/48.);
}
