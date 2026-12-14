import { useState, Children } from 'react';
import { ArrowUp, ArrowDown, GripVertical, Settings2 } from 'lucide-react';
import { usePreference } from '../../utils/usePreference';

export default function WidgetBoard({children}) {
    const sections = Children.toArray(children);
    const names = sections.map(child=>child.props['data-widget']);
    const [order,setOrder] = usePreference('board',[]);
    const [hidden,setHidden] = usePreference('hiddenWidgets',[]);
    const [editing,edit] = useState(false);
    const [drag,setDrag] = useState(null);
    const list = [...new Set([...order,...names])].filter(name=>names.includes(name));
    function move(name,index) {
        if (!name || !list.includes(name)) return;
        const next = list.filter(item=>item!==name);
        next.splice(index,0,name);
        setOrder(next);
    }
    return <>
        <div className="board-actions">
            <button type="button" aria-expanded={editing} onClick={()=>edit(!editing)}><Settings2 size={15}/>{editing?'Done':'Customise dashboard'}</button>
        </div>
        {editing && <div className="board-editor enterprise-card">
            <div className="flex justify-between"><strong>Show and reorder widgets</strong>
                <button type="button" onClick={()=>{setOrder([]);setHidden([]);}}>Reset</button>
            </div>
            {list.map((name,i)=><div key={name} draggable onDragStart={()=>setDrag(name)} onDragEnd={()=>setDrag(null)}
                onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(drag,i);}}>
                <GripVertical size={16}/>
                <label className="flex flex-1 gap-2"><input type="checkbox" checked={!hidden.includes(name)}
                    onChange={()=>setHidden(hidden.includes(name)?hidden.filter(n=>n!==name):[...hidden,name])}/>{name}</label>
                <button type="button" disabled={!i} aria-label={'Move '+name+' up'} onClick={()=>move(name,i-1)}><ArrowUp size={15}/></button>
                <button type="button" disabled={i===list.length-1} aria-label={'Move '+name+' down'} onClick={()=>move(name,i+1)}><ArrowDown size={15}/></button>
            </div>)}
        </div>}
        {list.filter(name=>!hidden.includes(name)).map(name=>sections[names.indexOf(name)])}
    </>;
}
