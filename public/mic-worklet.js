// Hands the microphone's sound to the call in small pieces.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(2048); this.at = 0; }
  process([input]) {
    const sound = input[0];
    if (sound) for (let i = 0; i < sound.length; i++) {
      this.piece[this.at++] = sound[i];
      if (this.at === this.piece.length) { this.port.postMessage(this.piece); this.piece = new Float32Array(2048); this.at = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
