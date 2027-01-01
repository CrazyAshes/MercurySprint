#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 occlusion;
layout(location=3) in vec4 beams;
uniform float openShell;
uniform vec2 reposition;
out vec2 incident;
uniform mat3 axes;
uniform vec3 eye;
uniform vec2 zoom;
uniform vec2 shift;
uniform float pass,rise,unclip,handset;
out vec3 P,N;
out float ao;
void main(){
  // Convert our identity-transform glTF (Y up) into the Z-up lighting space.
  P=vec3(position.x,-position.z,position.y);
  // Slide the straight leg completely clear of the bore before lifting.
  float extract=max(0.,(unclip-.66)/.34);
  P.z+=rise+.10*extract*extract;
  P.y-=sign(P.y)*.14*unclip;
  N=vec3(normal.x,-normal.z,normal.y);
  if(handset>0.){
    // Use the same radio as the pit shot. Rotate its local side onto the mat.
    mat2 turn=mat2(.8660254,.5,-.5,.8660254);
    vec2 xy=turn*(P.xy-vec2(5.61,.104));
    vec2 nn=turn*N.xy;
    P=vec3(2.692+xy.x,-.78+P.z,.281-xy.y);
    N=vec3(nn.x,N.z,-nn.y);
  }
  P.xy+=reposition;
  incident=mix(beams.xy,beams.zw,openShell);
  ao=occlusion.x;
  vec3 Q=(P*vec3(1.,1.,pass)-eye)*axes;
  gl_Position=vec4(Q.xy*zoom+shift*Q.z,1.006689*Q.z-.401338,Q.z);
}
