import { useId } from 'react';

export default function PowerGrid() {
    const tower = useId();
    return (
        <svg className="power-scene" viewBox="0 0 640 240" aria-hidden="true" fill="none">
            <defs>
                <g id={tower} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                    <path d="M-32 210 -9 94 -5 21 0 0 5 21 9 94 32 210M-28 192 23 166 -17 139 12 112 -9 94 8 68 -6 43 5 21M28 192 -23 166 17 139 -12 112 9 94 -8 68 6 43 -5 21"/>
                    {[30, 61, 92].map(y => <path key={y} transform={`translate(0 ${y})`} d="M-42 0 -6 -10H6L42 0ZM-40 0v8M40 0v8M-32 -2 -20 0 -12 -8M32 -2 20 0 12 -8"/>)}
                </g>
            </defs>
            <circle cx="438" cy="119" r="113" fill="currentColor" opacity=".06"/>
            <circle cx="438" cy="119" r="98" stroke="currentColor" opacity=".23" strokeDasharray="2 6"/>
            <path d="M0 210Q140 150 272 199T640 154V240H0Z" fill="currentColor" opacity=".07"/>
            <path d="M0 234Q135 221 230 201T500 205L640 182V240H0Z" fill="currentColor" opacity=".12"/>
            <use href={'#'+tower} transform="translate(232 108) scale(.5)" opacity=".66"/>
            <use href={'#'+tower} transform="translate(438 14)"/>
            <use href={'#'+tower} transform="translate(615 82) scale(.65)" opacity=".8"/>
            {[0,1,2].map(i => {
                const d = 'M0 '+(66+i*22)+' Q120 174 212 '+(127+i*15.5)+'M252 '+(127+i*15.5)+' Q320 148 398 '+(52+i*31)+'M478 '+(52+i*31)+' Q530 143 589 '+(107+i*20);
                return <g key={i}>
                    <path d={d} stroke="currentColor" opacity=".56"/>
                    <path d={d} className="power-flow" stroke="#bdfca4" strokeWidth="2" strokeLinecap="round" style={{animationDelay: -i*1.6+'s'}}/>
                </g>;
            })}
        </svg>
    );
}
