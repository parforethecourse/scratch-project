// Average downsampling with a persistent fractional phase between render blocks.
class LiveCapture extends AudioWorkletProcessor {
 constructor(){super();this.phase=0;this.sum=0;this.count=0;this.samples=[];}
 process(inputs){const channels=inputs[0];if(!channels?.length)return true;const size=channels[0].length,ratio=sampleRate/16000;for(let i=0;i<size;i++){let x=0;for(const channel of channels)x+=channel[i]||0;this.sum+=x/channels.length;this.count++;this.phase++;if(this.phase>=ratio){this.samples.push(this.sum/this.count);this.phase-=ratio;this.sum=0;this.count=0;}if(this.samples.length>=1024){const pcm=new Int16Array(1024);for(let j=0;j<1024;j++){const s=Math.max(-1,Math.min(1,this.samples[j]));pcm[j]=s<0?s*32768:s*32767;}this.port.postMessage(pcm.buffer,[pcm.buffer]);this.samples=[];}}return true;}
}
registerProcessor('scratch-live-capture',LiveCapture);
