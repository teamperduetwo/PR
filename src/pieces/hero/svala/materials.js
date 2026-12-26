import * as THREE from 'three';
// Shared look: soft wrapped light, golden back rim, optional skin scatter. All of it is plain forward shading.
export const rim={value:new THREE.Color('#ffc774').multiplyScalar(1.15)}, rimDir={value:new THREE.Vector3(.75,.42,-.8).normalize()};
export function stylize(m,{skin=0,rimAmt=1,env}={}){
  const sun=env?.sunDirection?{value:env.sunDirection}:rimDir;
  m.onBeforeCompile=s=>{
    s.uniforms.uRim=rim;s.uniforms.uRimDir=sun;
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>',`#include <common>\nuniform vec3 uRim;uniform vec3 uRimDir;`)
      .replace('#include <lights_physical_pars_fragment>',THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',
        (skin?`float rawNL=dot(geometryNormal,directLight.direction);vec3 wrapNL=smoothstep(vec3(-.42,-.16,-.10),vec3(1.02,1.0,1.0),vec3(rawNL));
        vec3 softLight=mix(vec3(dotNL),wrapNL,${skin.toFixed(2)})*directLight.color;`
        :`float rawNL=dot(geometryNormal,directLight.direction);vec3 softLight=mix(dotNL,smoothstep(-.18,1.,rawNL),.6)*directLight.color;`)+'\nvec3 irradiance = dotNL * directLight.color;')
        // Only diffuse light wraps: highlights blow up where the surface faces away from the light.
        .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert','reflectedLight.directDiffuse += softLight * BRDF_Lambert'))
      .replace('#include <opaque_fragment>',`{
        vec3 rd=normalize((viewMatrix*vec4(uRimDir,0.)).xyz);float nv=1.-saturate(dot(normal,normalize(vViewPosition)));
        float r=smoothstep(.52,.95,nv)*smoothstep(-.1,.7,dot(normal,rd));
        #ifdef USE_AOMAP
          r*=texture2D(aoMap,vAoMapUv).r;
        #endif
        outgoingLight+=uRim*r*(diffuseColor.rgb*.85+.12)*${rimAmt.toFixed(2)};}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'sty'+skin+'_'+rimAmt; return m;
}
// One call per outfit slot. Takes the material from the file and returns the finished one; it brings no lights.
export function heroMaterial(name,m,env){
  const o={map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,metalnessMap:m.metalnessMap,aoMap:m.aoMap,roughness:1,metalness:m.metalnessMap?1:0,aoMapIntensity:.9};
  if(m.normalScale)o.normalScale=m.normalScale;for(const t of [m.map,m.normalMap,m.roughnessMap])if(t)t.anisotropy=8;
  const P=x=>new THREE.MeshPhysicalMaterial({...o,...x});let r;
  if(name==='Skin')r=stylize(P({sheen:.2,sheenColor:'#ffb48c',sheenRoughness:.5,specularIntensity:.55}),{skin:.85,rimAmt:.55,env});
  else if(name==='Hair')r=stylize(P({sheen:.3,sheenColor:'#a8542a',sheenRoughness:.4,specularIntensity:.55}),{rimAmt:1.1,env});
  else if(name==='Eyes')r=stylize(new THREE.MeshPhysicalMaterial({map:m.map,roughness:.45,clearcoat:1,clearcoatRoughness:.04,emissive:'#ffffff',emissiveMap:m.map,emissiveIntensity:.07}),{rimAmt:0,env});
  else if(name==='Gear')r=stylize(P({}),{rimAmt:.9,env});
  else if(name==='Egg')r=stylize(P({sheen:.4,sheenColor:'#f2d58a',sheenRoughness:.4,clearcoat:.35,clearcoatRoughness:.35}),{rimAmt:1.1,env});
  else r=stylize(P({sheen:.5,sheenColor:name==='Cloak'?'#ff8a5a':'#ffe9c4',sheenRoughness:.65,specularIntensity:.35}),{rimAmt:.9,env});
  r.name=name;if(name==='Cloak')r.side=THREE.DoubleSide;return r}
