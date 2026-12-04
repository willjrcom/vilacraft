// Procedural geometry and matching physical parts for gable, shedroof.
export default function draw({T,g,parts,rec,ghost,w,h,d,color,type,previewMat,buildMaterial,roofPrism}) {
 {
  const solid=roofPrism(type,w,h,d),geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(solid.positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(solid.uvs,2));geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,previewMat||buildMaterial(color,rec.finish));mesh.castShadow=!ghost;mesh.receiveShadow=!ghost;g.add(mesh);g.userData.roofGeometry=geometry;
  for(const box of solid.strips)parts.push({min:new T.Vector3(...box.min),max:new T.Vector3(...box.max)});return;
 }
}
