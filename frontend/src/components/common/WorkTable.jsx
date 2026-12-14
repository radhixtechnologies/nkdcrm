import { Children, cloneElement, useLayoutEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Download, RotateCcw, Filter } from 'lucide-react';
import { usePreference } from '../../utils/usePreference';
import toast from 'react-hot-toast';

function csvField(value) {
    const text = value.trim().replace(/\s+/g,' ');
    return '"' + (/^[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"','""') + '"';
}

export default function WorkTable({ name, children }) {
    const [widths,resize] = usePreference('widths.'+name,{});
    const [term,filter] = useState('');
    const [column,choose] = useState('all');
    const [exact,setExact] = useState(false);
    const [labels,setLabels] = useState([]);
    const [selecting,setSelecting] = useState(false);
    const [selected,select] = useState([]);
    const [count,setCount] = useState(0);
    const ref = useRef(null);
    const frame = useRef(null);
    const drag = useRef(null);
    const [full,expand] = useState(false);
    const offset = selecting ? 1 : 0;

    useLayoutEffect(()=>{
        const table = ref.current;
        if (!table) return;
        const titles = Array.from(table.tHead?.rows[0]?.cells || []).slice(offset).map(cell=>cell.textContent.trim());
        if (JSON.stringify(titles)!==JSON.stringify(labels)) setLabels(titles);
        const needle=term.trim().toLowerCase();
        let total=0;
        for (const row of table.tBodies[0]?.rows || []) {
            const cells=Array.from(row.cells).slice(offset);
            const matches = cells.some((cell,i)=>{
                if (column!=='all' && i!==Number(column)) return false;
                const text=cell.textContent.trim().toLowerCase();
                return exact ? text===needle : text.includes(needle);
            });
            row.hidden=Boolean(needle && !matches);
            if (!row.hidden && row.cells.length>1) total++;
        }
        setCount(total);
    },[children,term,column,offset,exact,labels,full]);

    function rows() {
        return Array.from(ref.current.tBodies[0]?.rows || []).filter(row=>!row.hidden && row.dataset.record);
    }
    function download() {
        const records = rows().filter(row=>selected.includes(row.dataset.record));
        if (!records.length) return toast.error('Select visible rows first.');
        const lines=[ref.current.tHead.rows[0],...records].map(row=>Array.from(row.cells).slice(offset)
            .filter((cell,i)=>cell.getClientRects().length && !/^actions?$/i.test(labels[i]))
            .map(cell=>csvField(cell.innerText)).join(','));
        const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');
        link.href=url;
        link.download=name+'.csv';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    function adjust(i,w) {
        resize(old=>({...old,[i]:Math.max(80,Math.min(800,Math.round(w)))}));
    }
    function header(row) {
        if (!row || row.type!=='tr') return row;
        const cells=Children.toArray(row.props.children);
        return cloneElement(row,{},selecting && <th key="check"><input type="checkbox" aria-label="Select visible rows"
            checked={Boolean(count && selected.length===count)} onChange={e=>select(e.target.checked?rows().map(r=>r.dataset.record):[])}/></th>,
            cells.map((cell,i)=>{
                if(cell.type!=='th') return cell;
                return cloneElement(cell,{style:{...cell.props.style, minWidth:widths[i],width:widths[i]}},
                    cell.props.children,
                    <span role="separator" aria-label={'Resize '+(labels[i]||'column')} aria-orientation="vertical" tabIndex={0}
                        className="resize-handle" title="Drag or use the arrow keys to resize"
                        onClick={e=>e.stopPropagation()}
                        onKeyDown={e=>{ if(['ArrowLeft','ArrowRight'].includes(e.key)){
                            e.preventDefault(); adjust(i,e.currentTarget.parentElement.offsetWidth+(e.key==='ArrowLeft'?-16:16));
                        }}}
                        onPointerDown={e=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);
                            drag.current={x:e.clientX,w:e.currentTarget.parentElement.offsetWidth};}}
                        onPointerMove={e=>{if(drag.current && e.currentTarget.hasPointerCapture(e.pointerId)) adjust(i,drag.current.w+e.clientX-drag.current.x);}}
                        onLostPointerCapture={()=>{drag.current=null;}}/>);
            }));
    }
    function body(row,i) {
        if (!row || row.type!=='tr' || Children.count(row.props.children)<2) return row;
        const id=String(row.key??i);
        return cloneElement(row,{'data-record':id},selecting &&
            <td key="check" onClick={e=>e.stopPropagation()}><input type="checkbox" checked={selected.includes(id)} aria-label={'Select row '+(i+1)}
                onChange={e=>select(e.target.checked?[...selected,id]:selected.filter(x=>x!==id))}/></td>,row.props.children);
    }
    const contents=Children.map(children.props.children,group=>{
        if(!group) return group;
        if(group.type==='thead' && Children.count(group.props.children)===1)
            return cloneElement(group,{},Children.map(group.props.children,header));
        if(group.type==='tbody') return cloneElement(group,{},Children.map(group.props.children,body));
        return group;
    });
    function toggle(){
        if(full) frame.current.close();
        else frame.current.showModal();
        expand(!full);
    }
    const view=<>
        <div className="table-controls no-print">
            <Filter size={14}/>
            <select aria-label="Filter by column" value={column} onChange={e=>{choose(e.target.value);select([]);}}>
                <option value="all">All columns</option>
                {labels.map((label,i)=>label && <option key={i} value={i}>{label}</option>)}
            </select>
            <input type="search" aria-label="Filter visible table" placeholder="Filter rows" value={term}
                onChange={e=>{filter(e.target.value);select([]);}}/>
            <label><input type="checkbox" checked={exact} onChange={e=>{setExact(e.target.checked);select([]);}}/> Exact</label>
            <span aria-live="polite">{count} {count===1?'row':'rows'}</span>
            <button type="button" aria-pressed={selecting} onClick={()=>{setSelecting(!selecting);select([]);}}>{selecting?'Done':'Select'}</button>
            {selecting && <button type="button" disabled={!selected.length} onClick={download}><Download size={14}/>CSV ({selected.length})</button>}
            <button type="button" title="Reset columns and filters" aria-label="Reset columns and filters" onClick={()=>{resize({});filter('');choose('all');setExact(false);select([]);}}><RotateCcw size={15}/></button>
            <button type="button" title="Toggle full screen" aria-label="Toggle full screen" onClick={toggle}>{full?<Minimize size={16}/>:<Maximize size={16}/>}</button>
        </div>
        <div className="sheet-scroll" onClick={e=>{
            if (full && e.target.closest('tbody a,tbody button') && !e.target.closest('.inline-name')) frame.current.close();
        }}>{cloneElement(children,{ref},contents)}</div>
    </>;
    return <div className="work-table">
        {!full && view}
        <dialog ref={frame} className="sheet-full" aria-label={name} onClose={()=>expand(false)}>{full && view}</dialog>
    </div>;
}
