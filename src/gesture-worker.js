// Classic worker so that MediaPipe can load its WASM support scripts here.
// Only short-lived movement scores leave this worker. No identities or images.
const root='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0'
const model='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
let landmarker
async function loadTracker(){
  importScripts(root+'/vision_bundle.js')
  const {FaceLandmarker,FilesetResolver}=Vision
  const files=await FilesetResolver.forVisionTasks(root+'/wasm')
  landmarker=await FaceLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:model,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,
    outputFaceBlendshapes:true,minFaceDetectionConfidence:.6,minTrackingConfidence:.6
  })
  self.postMessage({ready:true})
}
function movements(result){
  const face=result.faceLandmarks?.[0],list=result.faceBlendshapes?.[0]?.categories
  if(!face?.[263]||!list?.length)return null
  const scores=Object.fromEntries(list.map(v=>[v.categoryName,v.score]))
  const eyeY=(face[33].y+face[263].y)/2,span=face[152].y-eyeY
  if(span<.075||Math.abs(face[33].y-face[263].y)>span*.28)return null
  return {pitch:(face[1].y-eyeY)/span,
    smile:Math.min(scores.mouthSmileLeft||0,scores.mouthSmileRight||0),
    brows:Math.max(scores.browInnerUp||0,Math.min(scores.browOuterUpLeft||0,scores.browOuterUpRight||0))}
}
self.onmessage=({data:{frame,time}})=>{
  try{
    const result=landmarker.detectForVideo(frame,time)
    self.postMessage({sample:movements(result),time})
  }catch{self.postMessage({error:true})}finally{frame.close()}
}
loadTracker().catch(()=>self.postMessage({error:true}))
