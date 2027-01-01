#version 300 es
precision highp float;
uniform mat3 axes;
uniform vec3 eye;
uniform vec2 zoom,shift;
uniform highp int tableTop;
void main(){
  if(tableTop==0){
    // Far plane: only uncovered samples need a floor or sky computation.
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(p*2.-1.,1.,1.);
  }else{
    // Work surface in the same Z space as the car and the physical edge.
    // The fan boundary is a rectangle with four 0.05 radius corners.
    vec2 p=vec2(0.);
    if(gl_VertexID>0){
      int i=(gl_VertexID-1)%36, corner=i/9;
      float theta=float(corner*8+i%9)*.19634954084936;
      p=vec2((corner==0||corner==3)?3.295:-3.295,corner<2?1.847:-1.847)
        +.05*vec2(cos(theta),sin(theta));
    }
    vec3 q=(vec3(p,0.)-eye)*axes;
    gl_Position=vec4(q.xy*zoom+shift*q.z,1.006689*q.z-.401338,q.z);
  }
}
