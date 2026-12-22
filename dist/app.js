import {kindNames,riskNames,topics,itemDate,filterItems} from './model.js';
import {RISK_RULES} from './risk-rules.js';
import {riskBadge,riskAssessmentMarkup} from './risk-view.js';
import {riskMethodologyMarkup} from './risk-methodology.js';
import {sourceCatalogView} from './source-model.js';
import {connectSourceGraph} from './source-graph.js';
import {validDate,periodBounds,makeBriefing,exportMarkdown,exportJson,briefingMarkdown} from './publication.js';

const main=document.querySelector('#main-content');
const iconPaths={search:'<circle cx="9" cy="9" r="6"/><path d="m14 14 4 4"/>',external:'<path d="M7 4h9v9M16 4 4 16"/>',back:'<path d="M16 10H4m5-5-5 5 5 5"/>',down:'<path d="m5 8 5 5 5-5"/>',share:'<path d="M10 13V2m-4 4 4-4 4 4M4 10v7h12v-7"/>',download:'<path d="M10 3v10m-4-4 4 4 4-4M4 17h12"/>'};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 20 20">${iconPaths[name]||iconPaths.external}</svg>`;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>value?value.slice(0,10).replaceAll('-','.'):'未披露';
const shortDate=value=>`${Number(value.slice(5,7))}月${Number(value.slice(8,10))}日`;
function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?esc(u.href):'';}catch{return '';}}
const sourceNames={anthropic:'Anthropic',openai:'OpenAI',microsoft:'Microsoft Security',trail:'Trail of Bits',unit42:'Unit 42',checkpoint:'Check Point',embrace:'Embrace The Red',pillar:'Pillar Security',zenity:'Zenity Labs',aws:'AWS Security',pdf:'AI事鉴 · PDF',github:'GitHub Advisories',seebug:'Seebug'};
const sourceLabel=source=>sourceNames[source.id]||source.shortName||source.name;
let items=[],sources=[],meta={},briefings={daily:[],weekly:[]},lastHash=location.hash||'#/feed',returnHash='#/feed',filtersOpen=false,searchTimer,toastTimer;
let disconnectGraph=()=>{},sourceFocus=null,renderedSource=null;
let inputMethod='pointer';
function loadRead(){try{const data=JSON.parse(localStorage.getItem('ai-security-observer:v1:read')||'[]');return new Set(Array.isArray(data)?data:[]);}catch{return new Set();}}
const read=loadRead();
function rememberRead(id){if(read.has(id))return;read.add(id);try{localStorage.setItem('ai-security-observer:v1:read',JSON.stringify([...read]));}catch{}}
function toast(text){const el=document.querySelector('#toast');el.textContent=text;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2000);}
function route(){
 const hash=location.hash.replace(/^#\/?/,'')||'feed';const [path,query='']=hash.split('?');const params=new URLSearchParams(query);let [view,id='']=path.split('/');
 if(['bookmarks','about'].includes(view))view='feed';try{id=decodeURIComponent(id);}catch{id='';}
 if(view==='item')id=items.find(item=>item.mergedFrom?.includes(id))?.id??id;
 return {view,id,params,q:params.get('q')||'',source:params.get('source')||'all',topic:params.get('topic')||'all',risk:params.get('risk')||'all',evidence:params.get('evidence')||'all',assessment:params.get('assessment')||'all',period:params.get('period')||'all',sort:params.get('sort')||'latest',unread:params.get('unread')==='1'};
}
function setParam(key,value,{replace=false}={}){
 const r=route();const defaults={q:'',source:'all',topic:'all',risk:'all',evidence:'all',assessment:'all',period:'all',sort:'latest',unread:'0'};
 if(!value||value===defaults[key])r.params.delete(key);else r.params.set(key,value);
 const next=`#/${r.view}${r.params.size?'?'+r.params.toString():''}`;
 if(replace){history.replaceState(null,'',next);lastHash=next;render(true);}else location.hash=next;
}
function reset(){const next=`#/${route().view}`;filtersOpen=false;const panel=document.querySelector('.filter-panel');if(panel)panel.open=false;if(location.hash===next){render();}else location.hash=next;}
const itemUrl=item=>`#/item/${encodeURIComponent(item.id)}`;
function tags(item,limit=3){return item.tags.slice(0,limit).map(tag=>`<span class="tag">${esc(tag)}</span>`).join('');}
function metadata(item,{withDate=false}={}){return `<div class="item-meta"><span class="kind ${esc(item.kind)}">${kindNames[item.kind]}</span><span class="meta-source">${esc(item.sourceName)}</span>${withDate?`<time datetime="${esc(itemDate(item))}">${date(itemDate(item))}</time>`:''}${item.evidence==='compilation'?'<span class="compilation-label">PDF 汇编</span>':''}</div>`;}
function viewItems(view){return items.filter(item=>view==='incidents'?item.kind==='incident':view==='research'?item.kind!=='incident':true);}
function usedSources(view){const data=viewItems(view);return sources.filter(source=>source.id!=='pdf').map(source=>({...source,count:data.filter(item=>item.sourceId===source.id).length})).filter(source=>source.count>0).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));}
function sourceSidebar(r){const available=usedSources(r.view);return `<aside class="source-sidebar" aria-label="按来源筛选"><h2 class="sidebar-heading">浏览来源 <span>${available.length}</span></h2><button class="source-button ${r.source==='all'?'active':''}" data-action="source" data-value="all" aria-pressed="${r.source==='all'}">全部来源 <span>${viewItems(r.view).length}</span></button>${available.map(source=>`<button class="source-button ${r.source===source.id?'active':''}" data-action="source" data-value="${esc(source.id)}" aria-pressed="${r.source===source.id}">${esc(sourceLabel(source))}<span>${source.count}</span></button>`).join('')}<a class="sidebar-footer" href="#/sources">查看全部来源 <span>↗</span></a></aside>`;}
function filters(r){const sourceOptions=usedSources(r.view);return `<form class="filter-form" id="filter-form" role="search" aria-label="搜索和筛选情报"><div class="search-row"><label class="search-box" for="search-input">${icon('search')}<input type="search" id="search-input" autocomplete="off" aria-label="搜索标题或内容" placeholder="搜索标题、内容或 CVE 编号…" value="${esc(r.q)}"></label><label class="mobile-source"><select class="select" id="source-filter" data-filter="source" aria-label="按来源筛选"><option value="all">全部来源</option>${sourceOptions.map(source=>`<option value="${esc(source.id)}" ${r.source===source.id?'selected':''}>${esc(sourceLabel(source))} (${source.count})</option>`).join('')}</select></label><details class="filter-panel" ${filtersOpen?'open':''}><summary>筛选 ${icon('down')}</summary><div class="filter-controls"><label>资料类型<select class="select" data-filter="evidence" aria-label="按来源证据筛选"><option value="all" ${r.evidence==='all'?'selected':''}>全部资料</option><option value="primary" ${r.evidence==='primary'?'selected':''}>一手披露</option><option value="compilation" ${r.evidence==='compilation'?'selected':''}>PDF 汇编</option></select></label><label>时间范围<select class="select" data-filter="period" aria-label="按时间范围筛选"><option value="all" ${r.period==='all'?'selected':''}>全部时间</option><option value="7" ${r.period==='7'?'selected':''}>最近 7 天</option><option value="30" ${r.period==='30'?'selected':''}>最近 30 天</option><option value="90" ${r.period==='90'?'selected':''}>最近 90 天</option></select></label><label>风险评估<select class="select" data-filter="assessment" aria-label="按风险评估状态筛选">${Object.entries(RISK_RULES.filters).map(([value,label])=>`<option value="${value}" ${r.assessment===value?'selected':''}>${label}</option>`).join('')}</select></label><label>排序<select class="select" data-filter="sort" aria-label="排序方式"><option value="latest" ${r.sort==='latest'?'selected':''}>最新在前</option><option value="oldest" ${r.sort==='oldest'?'selected':''}>最早在前</option><option value="risk" ${r.sort==='risk'?'selected':''}>风险优先</option></select></label><label class="toggle-unread"><input type="checkbox" id="unread-toggle" ${r.unread?'checked':''}>只看未读</label><button class="filter-reset" type="button" data-action="reset">清空筛选</button></div></details></div><div class="topic-row" aria-label="主题筛选">${topics.map(topic=>`<button type="button" class="topic-button ${r.topic===topic.id?'active':''}" data-action="topic" data-value="${topic.id}" aria-pressed="${r.topic===topic.id}">${topic.label}</button>`).join('')}</div>${r.risk!=='all'?`<div class="active-risk">${esc(riskNames[r.risk]||r.risk)}<button type="button" data-action="risk-reset" aria-label="取消风险筛选">×</button></div>`:''}</form>`;}
function article(item,{withDate=false}={}){const original=item.references.find(ref=>ref.role==='primary'&&safeUrl(ref.url));return `<article class="news-item ${read.has(item.id)?'is-read':''}" data-item-id="${esc(item.id)}"><div class="article-meta">${metadata(item,{withDate})}${riskBadge(item.riskAssessment)}</div><h2><a class="news-title" href="${itemUrl(item)}">${esc(item.title)}</a></h2><p class="news-summary">${esc(item.summary)}</p><div class="news-footer"><div class="item-tags">${tags(item,2)}</div><div class="article-links">${original?`<a href="${safeUrl(original.url)}" target="_blank" rel="noopener noreferrer">阅读原文 ${icon('external')}</a>`:''}</div></div></article>`;}
function listMarkup(list,{riskOrder=false}={}){
 if(!list.length)return '<div class="empty-state"><h2>没有匹配结果</h2><p>更换关键词或清空筛选。</p><button class="outline-button" data-action="reset">清空筛选</button></div>';
 if(riskOrder)return list.map(item=>article(item,{withDate:true})).join('');
 let previous='';
 return list.map(item=>{const value=itemDate(item);const heading=value!==previous?`<div class="day-label"><span class="year">${value.slice(0,4)}</span><time datetime="${value}">${shortDate(value)}</time><span class="date-rule"></span></div>`:'';previous=value;return heading+article(item);}).join('');
}
function feedPage(r){const title={feed:'最新情报',incidents:'真实事件',research:'研究披露'}[r.view];const list=filterItems(items,r,read,meta.updatedAt);return `<div class="reading-layout">${sourceSidebar(r)}<section class="content-column"><div class="sr-only"><h1>${title}</h1><span id="result-count" role="status">${list.length} 条情报</span></div>${filters(r)}<div class="export-bar"><span>${list.length} 条${r.sort==='risk'?' · ASO 由高到低':''}</span><div><button class="text-link" data-action="export-md" aria-label="导出 Markdown">${icon('download')}Markdown</button><button class="text-link" data-action="export-json" aria-label="导出 JSON">${icon('download')}JSON</button></div></div><div id="news-list" aria-live="polite">${listMarkup(list,{riskOrder:r.sort==='risk'})}</div></section></div>`;}
function activeBriefing(r){
 const mode=r.params.get('mode')==='weekly'?'weekly':'daily';
 const requested=r.params.get('date');
 const value=validDate(requested)?requested:briefings[mode][0]?.start||meta.updatedAt;
 const start=periodBounds(value,mode).start;
 return briefings[mode].find(entry=>entry.start===start)||makeBriefing(items,value,mode);
}
function briefingPage(r){
 const briefing=activeBriefing(r),byId=new Map(items.map(item=>[item.id,item]));
 const selected=r.params.get('date');
 return `<section class="briefing-page"><div class="page-heading"><h1>安全简报</h1><a class="text-link" href="./feed.xml">RSS 订阅 ↗</a></div><p class="briefing-intro">按已收录资料汇编，集中阅读事件、漏洞与研究进展。</p><form id="briefing-form" class="briefing-controls"><label for="briefing-mode">简报类型<select id="briefing-mode" class="select"><option value="daily" ${briefing.mode==='daily'?'selected':''}>按日</option><option value="weekly" ${briefing.mode==='weekly'?'selected':''}>按周 · 周一至周日</option></select></label><label for="briefing-date">${briefing.mode==='weekly'?'选择周内日期':'选择日期'}<input id="briefing-date" type="date" required value="${briefing.start}"></label><button class="outline-button" type="submit">查看简报</button><button class="outline-button" type="button" data-action="briefing-download">下载 Markdown</button></form>${selected&&!validDate(selected)?'<p class="date-notice" role="status">日期无效，已显示最近一期简报。</p>':''}<div class="briefing-layout"><aside class="briefing-archive" aria-label="简报归档"><h2>已收录日期</h2>${briefings[briefing.mode].map(entry=>`<a href="#/briefings?mode=${briefing.mode}&date=${entry.start}" ${entry.start===briefing.start?'aria-current="page"':''}>${date(entry.start)}${briefing.mode==='weekly'?` — ${date(entry.end)}`:''}<span>${entry.total} 条</span></a>`).join('')}</aside><article class="briefing-body"><header class="briefing-header"><p class="brand-kicker">JADE SECURITY BRIEFING</p><h2>安全${briefing.mode==='weekly'?'周报':'日报'}</h2><p class="briefing-period">${date(briefing.start)}${briefing.mode==='weekly'?` — ${date(briefing.end)}`:''}</p><p class="snapshot-label">覆盖 ${briefing.start} 至 ${briefing.end} · ${briefing.total} 条<br>按已收录资料汇编 · 资料更新 ${date(meta.updatedAt)}<br>人工整理，非实时核验；未收录不代表没有事件发生。</p></header>${!briefing.total?'<div class="empty-state"><h2>本站暂无收录</h2><p>请选择其他日期，或从左侧归档查看已有简报。</p></div>':briefing.sections.map(section=>`<section class="briefing-section"><h3>${section.label}<span>${section.itemIds.length} 条</span></h3>${section.itemIds.length?section.itemIds.map(id=>{const item=byId.get(id);return `<article class="briefing-item">${metadata(item,{withDate:true})}<h4><a href="${itemUrl(item)}">${esc(item.title)} →</a></h4><p>${esc(item.summary)}</p><dl><dt>影响范围</dt><dd>${esc(item.impact)}</dd><dt>处置建议</dt><dd>${esc(item.recommendation)}</dd><dt>证据与边界</dt><dd>${esc(item.limitations)}</dd></dl><a class="text-link" href="${itemUrl(item)}">查看详情与原始来源 →</a></article>`;}).join(''):'<p class="section-empty">本站暂无收录。</p>'}</section>`).join('')}</article></div></section>`;
}
function download(name,content,type){
 const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 toast('已生成下载文件');
}
function publicationBase(){return meta.preview?new URL('.',document.baseURI).href:meta.siteUrl;}
function sourceDetail(source){
 const count=items.filter(item=>item.sourceId===source.id).length;
 return `<section class="source-detail" aria-labelledby="source-detail-title"><div class="source-detail-heading"><div><span class="method-label">${esc(source.method.toUpperCase())}</span><h2 id="source-detail-title" tabindex="-1">${esc(source.name)}</h2></div><button class="source-close" type="button" data-action="source-close" data-value="${esc(source.id)}" aria-label="关闭来源详情">×</button></div><p class="source-description">${esc(source.description)}</p><div class="source-entry-links">${safeUrl(source.url)?`<a href="${safeUrl(source.url)}" target="_blank" rel="noopener noreferrer">访问来源 ${icon('external')}</a>`:''}${safeUrl(source.endpoint)?`<a href="${safeUrl(source.endpoint)}" target="_blank" rel="noopener noreferrer">获取入口 ${icon('external')}</a>`:''}${count?`<a href="#/feed?source=${esc(source.id)}">已收录 ${count} 条 →</a>`:'<span class="source-zero">已收录 0 条</span>'}</div><p class="source-status ${source.status==='reference'?'reference':''}">${source.status==='checked'?'公开入口已核验':'参考资料'} · ${date(source.checkedAt)}</p><details class="source-details"><summary>接入说明</summary><p>${esc(source.notes)}</p></details></section>`;
}
function sourcePage(r){
 const view=sourceCatalogView(sources,r);
 // Keep the address and detail state aligned after search, including deep links.
 if(r.source!=='all'&&!view.selected){r.params.delete('source');r.source='all';const next=`#/sources${r.params.size?'?'+r.params.toString():''}`;history.replaceState(null,'',next);lastHash=next;}
 renderedSource=view.selected?.id||null;
 return `<div class="page-heading"><h1>来源库</h1></div><form class="source-tools" id="source-search-form" role="search" aria-label="搜索来源库"><label class="search-box" for="source-search">${icon('search')}<input type="search" id="source-search" autocomplete="off" placeholder="搜索来源或分类…" aria-label="搜索来源" value="${esc(r.q)}"></label><span class="source-search-count" role="status">${r.q?`找到 ${view.count} 个来源`:''}</span></form>${view.count?`<section class="source-map" aria-label="来源分类关系图"><svg class="source-connections" aria-hidden="true" focusable="false">${view.groups.map(group=>`<path data-branch="${group.id}" class="${view.selected?.category===group.id?'is-selected':''}"></path>`).join('')}</svg><div class="source-hub"><div class="source-hub-count"><strong>${view.count}</strong><span>个来源</span></div><span class="source-hub-caption">${r.q?`共 ${view.total} 个 · `:''}${view.groups.length} 个分类</span></div><div class="source-branches">${view.groups.map(group=>`<section class="source-category ${view.selected?.category===group.id?'is-selected':''}" data-category="${group.id}" aria-labelledby="source-category-${group.id}"><h2 id="source-category-${group.id}">${group.label}<span>${group.sources.length}</span></h2><div class="source-members">${group.sources.map(source=>`<button type="button" id="source-node-${esc(source.id)}" class="source-node ${view.selected?.id===source.id?'is-selected':''}" data-action="source-detail" data-value="${esc(source.id)}" aria-pressed="${view.selected?.id===source.id}"${view.selected?.id===source.id?' aria-controls="source-detail-title"':''}>${esc(source.category==='database'||source.id==='seebug'?source.name:source.shortName||source.name)}</button>`).join('')}</div></section>`).join('')}</div></section>`:'<div class="empty-state"><h2>没有匹配来源</h2><button class="outline-button" type="button" data-action="source-clear">清空搜索</button></div>'}${view.selected?sourceDetail(view.selected):''}`;
}
function vulnerabilityDetails(item){
 const versions=item.affectedPackages?.length?`<section class="detail-section vulnerability-versions"><h2>受影响版本与修复</h2>${item.affectedPackages.map(p=>`<div class="package-entry"><h3>${esc(p.name)} <span>${esc(p.ecosystem)}</span></h3><dl class="package-versions"><div><dt>受影响版本</dt><dd>${esc(p.affectedRange||'未明确披露')}</dd></div><div><dt>修复版本</dt><dd>${esc(p.fixedVersion||'未明确披露')}</dd></div></dl></div>`).join('')}</section>`:'';
 const preconditions=item.preconditions?.length?`<section class="detail-section"><h2>利用条件</h2><ul class="preconditions">${item.preconditions.map(value=>`<li>${esc(value)}</li>`).join('')}</ul></section>`:'';
 return versions+preconditions;
}
function detailPage(id){
 const item=items.find(value=>value.id===id);if(!item)return notFound();rememberRead(id);
 const refs=item.references.filter(ref=>safeUrl(ref.url));const related=items.filter(value=>value.id!==id&&value.evidence==='primary'&&value.tags.some(tag=>item.tags.includes(tag))).slice(0,2);
 const identifiers=[...new Set([item.externalId,...(item.cveIds||[])].filter(Boolean))];
 return `<div class="back-row"><a class="back-link" href="${esc(returnHash)}">${icon('back')}返回列表</a><button class="outline-button" data-action="share" data-id="${esc(id)}">${icon('share')}复制链接</button></div><div class="detail-layout"><article class="detail-main">${metadata(item,{withDate:true})}<h1>${esc(item.title)}</h1><div class="item-tags">${tags(item)}</div>${identifiers.length?`<p class="detail-id">${identifiers.map(esc).join(' · ')}</p>`:''}<section class="detail-sources" aria-label="原始来源"><h2>原始来源</h2>${refs.map(ref=>`<a class="reference-link" href="${safeUrl(ref.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(ref.label)} ↗</strong><span>${esc(new URL(ref.url).hostname)}</span></a>`).join('')}${item.pdfPage?`<p class="pdf-reference">《2026年10月人工智能安全事件一览》第 ${Number(item.pdfPage)} 页 · ${esc(item.externalId)}</p>`:''}${!refs.length?'<p class="pdf-reference">PDF 汇编未附公开原始链接，原文待补。</p>':''}</section><p class="detail-deck">${esc(item.summary)}</p>${vulnerabilityDetails(item)}${riskAssessmentMarkup(item)}<section class="evidence-box"><h2>证据与边界</h2><p>${esc(item.limitations)}</p></section><section class="detail-section"><h2>已披露的影响</h2><p>${esc(item.impact)}</p></section><section class="detail-section"><h2>处置与关注</h2><p>${esc(item.recommendation)}</p></section></article><aside class="detail-rail"><h2>资料信息</h2><dl class="detail-dl"><div><dt>披露来源</dt><dd>${esc(item.sourceName)}</dd></div><div><dt>原始披露日期</dt><dd>${date(item.originalPublishedAt)}</dd></div>${item.cvePublishedAt?`<div><dt>CVE 发布日期</dt><dd>${date(item.cvePublishedAt)}</dd></div>`:''}<div><dt>事件发生时间</dt><dd>${esc(item.occurredAt||'未披露')}</dd></div><div><dt>风险类别</dt><dd>${riskNames[item.risk]}</dd></div><div><dt>涉及对象</dt><dd>${item.entities.map(esc).join('、')||'未具名'}</dd></div><div><dt>资料状态</dt><dd>${item.evidence==='primary'?'附原始披露':'PDF 汇编，待补原文'}</dd></div></dl></aside></div>${related.length?`<section class="related-section"><h2>相关情报</h2><div class="related-grid">${related.map(value=>`<article class="related-item">${metadata(value)}<h3><a href="${itemUrl(value)}">${esc(value.title)}</a></h3></article>`).join('')}</div></section>`:''}`;
}
function notFound(){return '<div class="empty-state"><h2>没有找到这条资料</h2><a class="outline-button" href="#/feed">返回最新情报 →</a></div>';}
function render(preserveFocus=false){
 const active=document.activeElement;const focusId=preserveFocus?active?.id:null;const cursor=preserveFocus&&active instanceof HTMLInputElement?active.selectionStart:null;
 const previousSource=renderedSource;const focusWasInDetail=!!active?.closest('.source-detail');
 disconnectGraph();renderedSource=null;
 const oldDetails=document.querySelector('.filter-panel');if(oldDetails)filtersOpen=oldDetails.open;
 const r=route();document.querySelectorAll('[data-nav]').forEach(link=>{const current=link.dataset.nav===r.view;link.classList.toggle('active',current);if(current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
 const nav=document.querySelector('.nav-links');const selected=nav.querySelector('[aria-current]');if(selected){const a=selected.getBoundingClientRect(),b=nav.getBoundingClientRect();if(a.right>b.right)nav.scrollLeft+=a.right-b.right+8;else if(a.left<b.left)nav.scrollLeft-=b.left-a.left+8;}
 const titles={feed:'最新情报',incidents:'真实事件',research:'研究披露',sources:'来源库',briefings:'安全简报','risk-rules':'评分规则'};
 document.title=`${r.view==='item'?(items.find(item=>item.id===r.id)?.title||'情报详情'):(titles[r.view]||'页面未找到')} | 复旦 JADE · AI 威胁情报站`;
 main.innerHTML=['feed','incidents','research'].includes(r.view)?feedPage(r):r.view==='sources'?sourcePage(r):r.view==='item'?detailPage(r.id):r.view==='briefings'?briefingPage(r):r.view==='risk-rules'?riskMethodologyMarkup(items):notFound();
 if(r.view==='sources'){const graph=document.querySelector('.source-map');if(graph)disconnectGraph=connectSourceGraph(graph);}
 const sourceTarget=sourceFocus||(focusWasInDetail&&!renderedSource?`source-node-${previousSource}`:null);sourceFocus=null;
 if(sourceTarget){const target=document.getElementById(sourceTarget);target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});}
 else if(focusId){const target=document.getElementById(focusId);target?.focus({preventScroll:true});if(cursor!==null&&target?.type==='search')try{target.setSelectionRange(cursor,cursor);}catch{}}
}
document.addEventListener('pointerdown',()=>inputMethod='pointer');document.addEventListener('keydown',()=>inputMethod='keyboard');
document.addEventListener('click',async event=>{
 if(event.target.closest('.skip-link')){event.preventDefault();main.focus();main.scrollIntoView();return;}
 const button=event.target.closest('[data-action]');if(!button)return;
 if(button.dataset.action==='source-detail'){
  clearTimeout(searchTimer);
  const value=button.dataset.value,query=document.querySelector('#source-search').value;
  if(query!==route().q)setParam('q',query,{replace:true});
  sourceFocus='source-detail-title';if(route().source===value)render();else setParam('source',value);
 }
 else if(button.dataset.action==='source-close'){sourceFocus=`source-node-${button.dataset.value}`;setParam('source','all');}
 else if(button.dataset.action==='source-clear'){sourceFocus='source-search';setParam('q','',{replace:true});}
 else if(button.dataset.action==='source')setParam('source',button.dataset.value);
 else if(button.dataset.action==='topic')setParam('topic',button.dataset.value);
 else if(button.dataset.action==='reset')reset();
 else if(button.dataset.action==='risk-reset')setParam('risk','all');
 else if(['export-md','export-json'].includes(button.dataset.action)){
  clearTimeout(searchTimer);
  const r=route(),q=document.querySelector('#search-input')?.value??r.q;
  if(q!==r.q)setParam('q',q,{replace:true});
  const current=route(),list=filterItems(items,current,read,meta.updatedAt);
  const {view,q:query,source,topic,risk,evidence,assessment,period,sort,unread}=current;
  const selection={view,q:query,source,topic,risk,evidence,assessment,period,sort,unread};
  const json=button.dataset.action==='export-json';
  download(`jade-${view}-${meta.updatedAt}.${json?'json':'md'}`,json?exportJson(list,meta,selection,publicationBase()):exportMarkdown(list,meta,publicationBase()),json?'application/json;charset=utf-8':'text/markdown;charset=utf-8');
 }
 else if(button.dataset.action==='briefing-download'){
  const briefing=activeBriefing(route());download(`jade-${briefing.mode}-${briefing.start}.md`,briefingMarkdown(briefing,items,meta,publicationBase()),'text/markdown;charset=utf-8');
 }
 else if(button.dataset.action==='share'){
  const url=new URL(location.href);url.hash=`/item/${encodeURIComponent(button.dataset.id)}`;
  try{await navigator.clipboard.writeText(url.href);toast('链接已复制');}catch{toast('可从浏览器地址栏复制链接');}
 }
});
document.addEventListener('change',event=>{if(event.target.matches('[data-filter]'))setParam(event.target.dataset.filter,event.target.value);if(event.target.id==='unread-toggle')setParam('unread',event.target.checked?'1':'0');});
document.addEventListener('input',event=>{if(['search-input','source-search'].includes(event.target.id)){const value=event.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>setParam('q',value,{replace:true}),180);}});
document.addEventListener('submit',event=>{if(event.target.id==='briefing-form'){event.preventDefault();const value=document.querySelector('#briefing-date').value;if(validDate(value))location.hash=`#/briefings?mode=${document.querySelector('#briefing-mode').value}&date=${value}`;return;}if(['filter-form','source-search-form'].includes(event.target.id)){event.preventDefault();clearTimeout(searchTimer);setParam('q',event.target.querySelector('input[type=search]').value,{replace:true});}});
document.addEventListener('keydown',event=>{if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)){const input=document.querySelector('#search-input,#source-search');if(input){event.preventDefault();input.focus();}}if(event.key==='Escape'&&event.target.closest('.source-detail')){event.preventDefault();sourceFocus=`source-node-${route().source}`;setParam('source','all');}else if(event.key==='Escape'&&event.target.matches('#search-input,#source-search')){clearTimeout(searchTimer);setParam('q','',{replace:true});}});
window.addEventListener('hashchange',()=>{clearTimeout(searchTimer);const previous=lastHash;lastHash=location.hash;const previousView=previous.replace(/^#\/?/,'').split(/[/?]/)[0];const current=route();if(current.view==='item'&&previousView!=='item')returnHash=previous;render();if(previousView!==current.view){window.scrollTo({top:0});if(inputMethod==='keyboard')main.focus({preventScroll:true});}});
window.addEventListener('storage',event=>{if(event.key==='ai-security-observer:v1:read'){read.clear();loadRead().forEach(id=>read.add(id));render();}});
function showUpdated(){
 const node=document.querySelector('#data-updated');
 if(!node||!/^\d{4}-\d{2}-\d{2}$/.test(meta.updatedAt||''))return;
 node.innerHTML=`资料更新 <time datetime="${meta.updatedAt}">${date(meta.updatedAt)}</time>`;
 node.title='人工整理的资料快照日期，非实时更新';node.hidden=false;
}
try{
 const responses=await Promise.all([fetch('./data/items.json'),fetch('./data/sources.json'),fetch('./data/briefings.json')]);if(responses.some(response=>!response.ok))throw new Error('资料读取失败');
 const [data,catalog,editions]=await Promise.all(responses.map(response=>response.json()));items=data.items;sources=catalog;meta=data.meta;briefings=editions;showUpdated();render();
}catch(error){main.innerHTML='<div class="empty-state"><h2>暂时无法载入资料</h2><p>请刷新页面重试。</p><button class="outline-button" id="reload-button">重新加载</button></div>';document.querySelector('#reload-button').addEventListener('click',()=>location.reload());console.error(error);}
