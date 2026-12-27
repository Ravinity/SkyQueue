// Artwork is drawn locally, including the tiny scenery in the navigation rail.
import {cosmic} from './palette.mjs';
export const mark=cosmic?
 '<path d="M27 4a17 17 0 1 0 15 25A17 17 0 0 1 27 4Z" fill="currentColor"/><path d="m34 4 2 7 6 2-6 2-2 7-2-7-6-2 6-2Z" fill="currentColor"/>':
 '<path d="M11 35a8 8 0 0 1-1-16A12 12 0 0 1 32 16a10 10 0 1 1 3 19Z" fill="currentColor"/><path d="m37 1 1.7 5.2L44 8l-5.3 1.8L37 15l-1.7-5.2L30 8l5.3-1.8Z" fill="currentColor"/><path stroke="#5a3569" fill="none" stroke-linecap="round" stroke-width="2.5" d="M14 25v2m5-6v10m5-13v15m5-11v7m5-5v2"/>';
export const emblem='<svg aria-hidden="true" viewBox="0 0 48 44">'+mark+'</svg>';
export function sky(id,cosmicTheme=cosmic){
 let n=827;const random=()=>((n=n*16807%2147483647)/2147483647);
 const many=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
 const paint=name=>'url(#'+id+name+')';
 const grad=(name,colors)=>'<linearGradient id="'+id+name+'" x2="0" y2="1">'+colors.map((color,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+color+'"/>').join('')+'</linearGradient>';
 const stars=many(180,()=>'<circle cx="'+Math.floor(random()*1200)+'" cy="'+Math.floor(random()*169)+'" r="'+(.35+random()).toFixed(1)+'" opacity="'+(.2+random()*.7).toFixed(2)+'"/>');
 const sparkle=(x,y,r)=>`<path transform="translate(${x} ${y}) scale(${r})" d="M0-1Q.08-.08.78 0Q.08.08 0 1Q-.08.08-.78 0Q-.08-.08 0-1Z"/>`;
 const flare=many(18,()=>sparkle(80+~~(random()*1100),12+~~(random()*142),2+~~(random()*6)));
 const pink=['#393069','#884e9e','#ee89aa','#ffcca2','#ba7298'];
 const blue=['#171441','#382c77','#8157b6','#f39fb9','#694199'];
 const moon=cosmicTheme?`<circle cx="892" cy="103" r="55" fill="#ffdf99"/><circle cx="911" cy="89" r="52" fill="#493678"/><circle cx="893" cy="102" r="76" fill="none" stroke="#ffdeb0" opacity=".48" stroke-dasharray="1 5"/>
 <g fill="none" stroke="#ffe0b3" opacity=".76"><ellipse cx="893" cy="104" rx="123" ry="18" transform="rotate(-23 893 104)"/><path d="M992 43 1055 84 1103 42 1164 66 1143 103 1055 84M721 45 757 94 712 119 675 66 721 45"/></g>
 <g fill="#fff1b9">${[[992,43],[1055,84],[1103,42],[1164,66],[1143,103],[721,45],[757,94],[712,119],[675,66]].map(([x,y])=>sparkle(x,y,6)).join('')}</g>`:
 `<circle cx="889" cy="138" r="62" fill="${paint('sun')}"/><circle cx="889" cy="138" r="78" fill="none" stroke="#ffeaaf" opacity=".38"/><g fill="none" stroke="#5b335e" stroke-width="2.4" stroke-linecap="round"><path d="M740 104q10-5 17 3q2-10 14-12m-57 25q7-4 12 2q2-6 10-7m39 11q6-3 10 2q3-6 9-7"/></g>`;
 const hills=cosmicTheme?
 `<path d="M0 178H551L663 113L741 180L789 149L875 196L995 132L1020 142L1123 80L1200 126V280H0Z" fill="#7453a8"/>
 <path d="M789 149 836 188 814 175 808 177M995 132 938 188 952 163 958 163M1123 80 1088 132 1092 111 1050 145 1066 123 1034 139" fill="#eeb5ee"/>
 <path d="M0 202H555L672 142L844 211H929L1055 152L1077 162L1196 106L1200 280H0Z" fill="#483577"/>
 <path d="M0 207H1200V280H0Z" fill="${paint('lake')}"/>
 <g stroke="#ffcbaa" opacity=".58">${many(33,i=>{const x=891+~~(random()*80)-40;return `<path d="M${x} ${209+i*2}h${~~(random()*44)+2}"/>`})}</g>
 <path fill="#261e51" d="M0 134L711 198 856 225 683 247 995 270 1200 165V280H0Z"/>
 <g fill="#151334">${many(65,i=>{const x=i*4+947,y=266-(x-947)*.30;return `<path transform="translate(${x} ${y}) scale(${(.18+random()*(x-945)*.005).toFixed(2)})" d="M0-74 -8-50 -4-52 -14-32 -8-34 -20-11 -12-14 -22 1H22L12-14 20-11 8-34 14-32 4-52 8-50Z"/>`})}</g><path fill="#151334" d="M931 270 1200 186V280H931Z"/>`:
 `<g fill="#ffdfcc" opacity=".72"><path d="M583 137q136-6 155 0l-39 3zm263 3 128-4 30 4-81 2zm122-31q78-12 164-3l-108 5zm-208 51 202-4-154 7z"/></g>
 <path d="M0 112Q660 76 883 234H0ZM850 220Q1100 105 1200 117V275H850Z" fill="#ab6798"/>
 ${[
 'M0 140 Q240 35 439 110 Q507 60 557 122 Q586 99 612 129 Q676 115 710 161 Q752 143 776 177 Q824 169 852 191 Q873 177 896 182 Q923 141 959 158 Q977 116 1022 133 Q1080 58 1141 99 Q1178 68 1220 85',
 'M0 151 Q230 23 426 83 Q469 54 515 100 Q565 89 584 139 Q628 115 662 165 Q693 161 708 194 Q753 176 770 207 Q813 185 852 222 Q900 199 944 211 Q968 149 1014 175 Q1040 142 1082 152 Q1102 97 1154 119 Q1174 99 1210 111',
 'M0 210 Q310 65 440 160 Q517 108 574 172 Q604 156 623 184 Q676 159 703 219 Q736 194 769 221 Q819 203 855 248 Q902 212 945 248 Q972 199 1014 210 Q1041 166 1092 195 Q1132 131 1181 166 Q1190 141 1220 144'
 ].map((d,i)=>`<path d="${d}V300H0Z" stroke="${['#ffd0b4','#efa4c3','#af7ba9'][i]}" stroke-width="1.6" fill="${paint('cloud'+i)}"/>`).join('')}`;
 return `<svg class="landscape" aria-hidden="true" viewBox="0 0 1200 270" preserveAspectRatio="xMaxYMid slice"><defs>
 ${grad('sky',cosmicTheme?blue:pink)}${grad('sun',['#fff6d7','#ffcea3'])}${grad('lake',['#bd8dd0','#5a4390'])}
 ${grad('cloud0',['#ffc2bb','#ce7fab','#a26ea5'])}${grad('cloud1',['#eaa6bf','#9863a0','#774889'])}${grad('cloud2',['#aa70a3','#5e3b7e'])}
 <radialGradient id="${id}halo"><stop stop-color="${cosmicTheme?'#b29aff':'#ffe284'}" stop-opacity=".72"/><stop offset="1" stop-color="#faacbf" stop-opacity="0"/></radialGradient></defs>
 <rect width="1200" height="270" fill="${paint('sky')}"/><circle cx="890" cy="130" r="212" fill="${paint('halo')}"/>
 <g fill="#fff">${stars}</g><g class="spark" fill="#fff7df">${flare}</g>${moon}${hills}</svg>`;
}
