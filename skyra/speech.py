"""Optional helper. Load only an already-downloaded local faster-whisper directory."""
import os,sys
os.environ['HF_HUB_OFFLINE']='1'
from faster_whisper import WhisperModel
def ts(v):
    ms=round(v*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
model=WhisperModel(sys.argv[1],device=sys.argv[2],local_files_only=True,compute_type='int8' if sys.argv[2]=='cpu' else 'float16')
segments,_=model.transcribe('speech.wav',word_timestamps=True, vad_filter=True)
with open('speech.srt','w',encoding='utf8') as out:
    i=0
    for segment in segments:
        words=segment.words or []
        for n in range(0,len(words),4):
            chunk=words[n:n+4]
            i+=1
            print(i,ts(chunk[0].start)+' --> '+ts(chunk[-1].end),''.join(x.word for x in chunk).strip(),'',
                  sep='\n',file=out)
