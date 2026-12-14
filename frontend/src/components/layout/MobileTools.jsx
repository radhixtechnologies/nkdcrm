import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Plus, RotateCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function MobileTools({ main, openMenu, refresh, hidden }) {
    const { pathname } = useLocation();
    const { hasPermission } = useAuth();
    const [open, setOpen] = useState(false);
    const [pull, setPull] = useState(0);
    const start = useRef(null);
    useEffect(() => { setOpen(false); }, [pathname,hidden]);
    useEffect(() => {
        const node = main.current;
        if (hidden || open || !node) return;
        const begin = e => {
            start.current = null;
            if (!matchMedia('(max-width:767px)').matches || e.touches.length !== 1 || e.target.closest('form,button,a,input,select,textarea,table,.fixed,.leaflet-container,[role=dialog],.overflow-x-auto')) return;
            const {clientX:x,clientY:y} = e.touches[0];
            start.current = {x,y,top:node.scrollTop <= 0 && pathname==='/dashboard' && !document.querySelector('dialog[open]')};
        };
        const move = e => {
            if (!start.current || e.touches.length!==1) { start.current=null; setPull(0); return; }
            const {x,y,top}=start.current;
            const dx=e.touches[0].clientX-x, dy=e.touches[0].clientY-y;
            if (top && dy>12 && dy>2*Math.abs(dx) && node.scrollTop<=0) {
                if(e.cancelable) e.preventDefault();
                setPull(Math.min(dy,100));
            }
        };
        const end = e => {
            const point=start.current;
            start.current=null;
            setPull(0);
            if (!point || e.type==='touchcancel') return;
            const dx=e.changedTouches[0].clientX-point.x, dy=e.changedTouches[0].clientY-point.y;
            if (point.x<36 && dx>78 && Math.abs(dy)<40) openMenu();
            else if (point.top && dy>85 && dy>2*Math.abs(dx) && node.scrollTop<=0) refresh();
        };
        node.addEventListener('touchstart',begin,{passive:true});
        node.addEventListener('touchmove',move,{passive:false});
        node.addEventListener('touchend',end);
        node.addEventListener('touchcancel',end);
        return ()=>{ for(const [name,fn] of Object.entries({touchstart:begin,touchmove:move,touchend:end,touchcancel:end})) node.removeEventListener(name,fn); };
    },[main,pathname,hidden,open,refresh,openMenu]);
    if (hidden) return null;
    const links = [['ATTENDANCE','/mobile','Punch time'],['SITE_EXPENSES','/site-expenses','Site expenses'],['DPR','/dpr','Daily reports'],['LEAVES','/leaves','Leave requests']].filter(([key])=>hasPermission(key,'can_view'));
    return <div className="md:hidden">
        {pull>0 && <span className="pull-note"><RotateCw size={16} style={{rotate:pull*3+'deg'}}/>{pull>=85?'Release to refresh':'Pull to refresh'}</span>}
        {open && <button className="quick-backdrop" aria-label="Close shortcuts" onClick={()=>setOpen(false)}/>}
        {links.length>0 && pathname==='/dashboard' && <div className="quick-stack">
            {open && links.map(([,to,text])=><Link key={to} to={to}>{text}</Link>)}
            <button className="studio-primary" aria-label="Quick actions" aria-expanded={open} onClick={()=>setOpen(!open)}><Plus size={20}/></button>
        </div>}
    </div>;
}
