import { useState } from 'react';
import { Pencil, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import siteService from '../../services/siteService';
import { extractApiError } from '../../services/api';

export default function InlineName({site,refresh}) {
    const [name,edit]=useState(null);
    const [busy,save]=useState(false);
    if(name===null) return <div className="inline-name">{site.site_name}
        <button type="button" aria-label="Rename site" title="Rename site" onClick={()=>edit(site.site_name)}><Pencil size={13}/></button></div>;
    return <form className="inline-name" onSubmit={async e=>{
        e.preventDefault();
        if(!name.trim() || busy) return;
        save(true);
        try {
            await siteService.updateSite(site.site_id,{site_name:name.trim()});
            await refresh();
            toast.success('Site renamed');
            edit(null);
        } catch(error) { toast.error(extractApiError(error,'Could not rename site')); }
        finally { save(false); }
    }}>
        <input aria-label="Site name" autoFocus required maxLength={150} value={name} onChange={e=>edit(e.target.value)}
            onKeyDown={e=>{if(e.key==='Escape') edit(null);}}/>
        <button disabled={busy || !name.trim()} aria-label="Save name"><Check size={15}/></button>
        <button disabled={busy} type="button" aria-label="Cancel" onClick={()=>edit(null)}><X size={15}/></button>
    </form>;
}
