import {notFound} from 'next/navigation';
import {workflows,getWorkflow} from '../../../lib/workflows.mjs';
import Workflow from '../../../components/Workflow';
export function generateStaticParams(){return workflows.map(w=>({slug:w.slug}))}
export const dynamicParams=false;
export async function generateMetadata({params}){const {slug}=await params;return {title:getWorkflow(slug)?.title||'Workflow'}}
export default async function Page({params}){const {slug}=await params;const workflow=getWorkflow(slug);if(!workflow)notFound();return <Workflow key={workflow.slug} workflow={workflow}/>}
