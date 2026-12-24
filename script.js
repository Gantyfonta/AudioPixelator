let audioContext;
let originalBuffer;

document.getElementById('audioInput').addEventListener('change', handleFileSelect);
document.getElementById('processButton').addEventListener('click', processAudio);
document.getElementById('downloadButton').addEventListener('click', downloadAudio);
document.getElementById('pixelationLevel').addEventListener('input', updatePixelValue);

function updatePixelValue(e) {
    document.getElementById('pixelValue').textContent = e.target.value;
}

async function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            if (!audioContext) {
                audioContext = new (window.AudioContext || window.webkitAudioContext)();
            }
            
            originalBuffer = await audioContext.decodeAudioData(e.target.result);
            
            // Set up original audio player
            const originalBlob = new Blob([e.target.result], { type: file.type });
            document.getElementById('originalAudio').src = URL.createObjectURL(originalBlob);
            
            document.getElementById('processButton').disabled = false;
        } catch (err) {
            console.error('Error loading audio file:', err);
        }
    };
    reader.readAsArrayBuffer(file);
}

async function processAudio() {
    if (!originalBuffer) return;

    const pixelationLevel = parseInt(document.getElementById('pixelationLevel').value);
    const numberOfSamples = Math.floor(originalBuffer.length / pixelationLevel);
    
    const pixelatedBuffer = audioContext.createBuffer(
        originalBuffer.numberOfChannels,
        originalBuffer.length,
        originalBuffer.sampleRate
    );

    for (let channel = 0; channel < originalBuffer.numberOfChannels; channel++) {
        const originalData = originalBuffer.getChannelData(channel);
        const pixelatedData = pixelatedBuffer.getChannelData(channel);

        for (let i = 0; i < numberOfSamples; i++) {
            const startIdx = i * pixelationLevel;
            const endIdx = Math.min(startIdx + pixelationLevel, originalBuffer.length);
            
            // Calculate average value for this segment
            let sum = 0;
            for (let j = startIdx; j < endIdx; j++) {
                sum += originalData[j];
            }
            const avgValue = sum / (endIdx - startIdx);
            
            // Apply the average value to all samples in this segment
            for (let j = startIdx; j < endIdx; j++) {
                pixelatedData[j] = avgValue;
            }
        }
    }

    // Convert buffer to WAV and create audio element
    const wavBlob = await bufferToWav(pixelatedBuffer);
    document.getElementById('pixelatedAudio').src = URL.createObjectURL(wavBlob);
    document.getElementById('downloadButton').disabled = false;
}

async function downloadAudio() {
    const audioSrc = document.getElementById('pixelatedAudio').src;
    const response = await fetch(audioSrc);
    const blob = await response.blob();
    
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = 'pixelated_audio.wav';
    
    document.body.appendChild(a);
    a.click();
    
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
}

function bufferToWav(buffer) {
    const interleaved = new Float32Array(buffer.length * buffer.numberOfChannels);
    
    // Interleave channels
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const channelData = buffer.getChannelData(channel);
        for (let i = 0; i < buffer.length; i++) {
            interleaved[i * buffer.numberOfChannels + channel] = channelData[i];
        }
    }

    const dataView = encodeWAV(interleaved, buffer.numberOfChannels, buffer.sampleRate);
    return new Blob([dataView], { type: 'audio/wav' });
}

function encodeWAV(samples, numChannels, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);

    floatTo16BitPCM(view, 44, samples);

    return view;
}

function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}

function floatTo16BitPCM(output, offset, input) {
    for (let i = 0; i < input.length; i++, offset += 2) {
        const s = Math.max(-1, Math.min(1, input[i]));
        output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
}
