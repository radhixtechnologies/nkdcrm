import { useRef, useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import toast from 'react-hot-toast';

export default function VoiceInput({ onText }) {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    const current = useRef(null);
    const [active,setActive] = useState(false);
    useEffect(()=>()=>{ if (current.current) {
        current.current.onresult = current.current.onerror = current.current.onend = null;
        current.current.abort();
    } },[]);
    if (!Speech) return null;
    function toggle() {
        if (current.current) return current.current.stop();
        try {
            const speech = new Speech();
            current.current = speech;
            speech.lang = navigator.language.startsWith('hi') ? 'hi-IN' : 'en-IN';
            speech.onresult = e=>onText(e.results[0][0].transcript);
            speech.onend = ()=>{ setActive(false); current.current=null; };
            speech.onerror = ()=>toast.error('Voice unavailable. Check microphone permission or type instead.');
            speech.start();
            setActive(true);
        } catch { current.current=null; toast.error('Voice input unavailable'); }
    }
    return <button type="button" onClick={toggle} aria-label={active?'Stop listening':'Start voice input'} aria-pressed={active}
        className={active?'rounded-lg p-2 text-rose-600 bg-rose-50 animate-pulse':'rounded-lg p-2 text-slate-500 hover:bg-sky-50'}>
        {active?<MicOff size={17}/>:<Mic size={17}/>}</button>;
}
