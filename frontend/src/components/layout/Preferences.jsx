import { useEffect, useRef, useState } from 'react';
import { Monitor, Sun, Moon, X, Check, SlidersHorizontal } from 'lucide-react';
import { useToasterStore } from 'react-hot-toast';
import { playClick } from '../../utils/navigationSound';

const defaults = { theme: 'system', color: '#0874ab', volume: 45, haptic: false, alerts: true, motion: true };
export function preferences() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem('nkd.appearance')) }; }
    catch { return defaults; }
}
function apply(p) {
    const root = document.documentElement;
    const dark = p.theme === 'dark' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.motion = p.motion ? 'on' : 'off';
    const colour = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : defaults.color;
    root.style.setProperty('--accent', colour);
    const rgb = colour.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
    const luminance=rgb.reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
    root.style.setProperty('--action', 'color-mix(in srgb,'+colour+' '+(luminance>.45?35:luminance>.18?55:84)+'%,#00213c)');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101d2c' : p.color);
}
apply(preferences());

export function Feedback() {
    const { toasts } = useToasterStore();
    const last = useRef(null);
    useEffect(() => {
        const first = toasts[0];
        if (!first?.visible) return;
        const id = first.id + first.createdAt + first.type;
        if (last.current === id) return;
        last.current = id;
        if (preferences().alerts && ['success','error','blank'].includes(first.type)) playClick(first.type);
    }, [toasts]);
    useEffect(() => {
        const media = matchMedia('(prefers-color-scheme: dark)');
        const sync = () => apply(preferences());
        media.addEventListener('change', sync);
        window.addEventListener('storage', sync);
        return () => {
            media.removeEventListener('change', sync);
            window.removeEventListener('storage', sync);
        };
    }, []);
    return null;
}

export default function Preferences() {
    const dialog = useRef(null);
    const [p, set] = useState(preferences);
    const update = changes => {
        const next = { ...p, ...changes };
        set(next);
        apply(next);
        try { localStorage.setItem('nkd.appearance', JSON.stringify(next)); } catch { /* session only */ }
    };
    return <>
        <button type="button" className="prefs-open" title="Appearance and feedback" aria-label="Appearance and feedback"
            onClick={() => dialog.current.showModal()}><SlidersHorizontal size={17} /></button>
        <dialog ref={dialog} className="prefs-dialog" aria-label="Appearance and feedback">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Appearance and feedback</h2>
                <button type="button" aria-label="Close settings" onClick={() => dialog.current.close()}><X size={18}/></button>
            </div>
            <p>Theme</p>
            <div className="grid grid-cols-3 gap-2">{[['light',Sun],['dark',Moon],['system',Monitor]].map(([key,Icon]) =>
                <button type="button" key={key} className="mode-choice" aria-pressed={p.theme === key} onClick={() => update({theme:key})}>
                    <Icon size={17}/>{key}
                </button>)}</div>
            <p>Accent colour</p>
            <div className="flex items-center gap-3">
                {['#0874ab','#08795f','#6647ba','#ab426e','#a95316'].map(color =>
                    <button type="button" key={color} className="swatch" aria-label={'Use '+color} aria-pressed={color===p.color}
                        style={{background:color}} onClick={() => update({color})}>{p.color===color && <Check size={16}/>}</button>)}
                <input aria-label="Custom colour" type="color" value={p.color} onChange={e=>update({color:e.target.value})}/>
            </div>
            <label className="flex justify-between mt-6" htmlFor="sound-level">Sound volume <strong>{p.volume}%</strong></label>
            <input id="sound-level" type="range" className="w-full" min="0" max="100" value={p.volume}
                onChange={e=>update({volume:Number(e.target.value)})} onPointerUp={()=>playClick('success')}/>
            {[['alerts','Save, error and notification sounds'],['motion','Animated effects'],['haptic','Vibration on supported phones']].map(([key,label])=>
                <label className="setting-row" key={key}>{label}<input type="checkbox" checked={p[key]} onChange={()=>update({[key]:!p[key]})}/></label>)}
            <div className="flex items-center justify-between mt-4"><button type="button" onClick={()=>update(defaults)}>Reset defaults</button>
                <button type="button" className="studio-primary" onClick={()=>dialog.current.close()}>Done</button></div>
        </dialog>
    </>;
}
