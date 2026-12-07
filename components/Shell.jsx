'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useState} from 'react';
import {workflows} from '../lib/workflows.mjs';
import Icon from './Icons';
export default function Shell({children}) {
 const pathname=usePathname(); const [open,setOpen]=useState(false);
 return <div className="app-shell"><aside className={'sidebar '+(open?'mobile-open':'')}><Link className="brand" href="/" onClick={()=>setOpen(false)}><span className="brand-mark">g<span>.</span></span><span>Giovan’s<br/><strong>workflows</strong></span></Link><div className="side-caption">PERSONAL ENGINEERING HANDBOOK</div><Link href="/" onClick={()=>setOpen(false)} className={'side-link '+(pathname==='/'?'active':'')}><Icon name="home"/>Overview</Link><div className="side-caption section-label">THE WORKFLOWS <span>07</span></div><nav aria-label="Workflow navigation">{workflows.map(w=><Link onClick={()=>setOpen(false)} href={'/workflows/'+w.slug+'/'} key={w.slug} className={'side-link '+(pathname.includes(w.slug)?'active':'')}><Icon name={w.icon} size={19}/><span>{w.title}</span></Link>)}</nav><div className="side-bottom"><div className="notebook-mark"><Icon name="book"/><span>Less guessing.<br/>More repeatable steps.</span></div><span className="small">Working notes · Python & web systems</span></div></aside><div className="main-shell"><div className="topbar"><button className="mobile-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>Menu</button><span>Giovan Aaron <span className="separator">/</span> Engineering notes</span><span className="top-meta">A reference to build with</span></div>{children}<footer className="page-footer"><span>Giovan’s workflows <span className="separator">/</span> A living engineering notebook</span><span>Examples are fictional · Notes stay in this browser</span></footer></div></div>
}
