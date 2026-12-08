import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { AlertCircle, Layers3, LoaderCircle, Maximize, Network, Search, X } from 'lucide-react'
import { getTalentGraph } from './talentApi'
import type { GraphNodeData, TalentGraph } from './talentTypes'
import './TalentModules.css'

type GraphNodeView = { source: GraphNodeData }
type FlowNode = Node<GraphNodeView, 'talentNode'>
type GraphFilters = { category: string; department: string; academicYear: string }

const kindColors = {
  student: '#00d9ff',
  skill: '#9b82ff',
  project: '#55d6a5',
  interest: '#f5ad72',
}

function TalentGraphNode({ data }: NodeProps<FlowNode>) {
  const { source } = data
  const icons = { student: 'STUDENT', skill: 'SKILL', project: 'PROJECT', interest: 'INTEREST' }
  return (
    <div className={`talent-flow-node node-${source.kind}`}>
      <Handle type="target" position={Position.Left} className="flow-handle" />
      <span className="flow-node-kind">{icons[source.kind]}</span>
      <strong>{source.name}</strong>
      <small>{source.kind === 'student' ? `${source.department} · ${source.academic_year}` : source.category ?? source.kind}</small>
      {source.is_demo && <i className="flow-demo-mark">DEMO</i>}
      <Handle type="source" position={Position.Right} className="flow-handle" />
    </div>
  )
}

const nodeTypes = { talentNode: TalentGraphNode }

function makeFlowNodes(graph: TalentGraph, filters: GraphFilters, search: string): FlowNode[] {
  const students = graph.nodes.filter((node) =>
    node.kind === 'student'
    && (!filters.department || node.department === filters.department)
    && (!filters.academicYear || node.academic_year === filters.academicYear),
  )
  const skills = graph.nodes.filter((node) =>
    node.kind === 'skill' && (!filters.category || node.category === filters.category),
  )
  const projects = graph.nodes.filter((node) => node.kind === 'project')
  const interests = graph.nodes.filter((node) => node.kind === 'interest')
  let visibleNodes = [...students, ...skills, ...projects, ...interests]

  if (search.trim()) {
    const matches = visibleNodes.filter((node) => node.name.toLowerCase().includes(search.trim().toLowerCase()))
    const matchedIds = new Set(matches.map((node) => node.id))
    const related = new Set(matchedIds)
    graph.edges.forEach((edge) => {
      if (matchedIds.has(edge.source)) related.add(edge.target)
      if (matchedIds.has(edge.target)) related.add(edge.source)
    })
    visibleNodes = visibleNodes.filter((node) => related.has(node.id))
  }

  const columns = [
    { list: students, x: 60, gap: 142 },
    { list: skills, x: 430, gap: 94 },
    { list: projects, x: 830, gap: 210 },
    { list: interests, x: 260, gap: 92 },
  ]
  const positions = new Map<string, { x: number; y: number }>()
  columns.forEach(({ list, x, gap }, columnIndex) => {
    const start = columnIndex === 3 ? 510 : 54
    list.forEach((node, index) => positions.set(node.id, { x, y: start + index * gap }))
  })

  return visibleNodes.map((source) => ({
    id: source.id,
    type: 'talentNode',
    position: positions.get(source.id) ?? { x: 100, y: 80 },
    data: { source },
  }))
}

function TalentGraphCanvas({
  graph,
  filters,
  search,
  onSelect,
}: {
  graph: TalentGraph
  filters: GraphFilters
  search: string
  onSelect: (node: GraphNodeData) => void
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const { fitView } = useReactFlow<FlowNode, Edge>()

  useEffect(() => {
    const nextNodes = makeFlowNodes(graph, filters, search)
    const visible = new Set(nextNodes.map((node) => node.id))
    setNodes(nextNodes)
    setEdges(graph.edges
      .filter((edge) => visible.has(edge.source) && visible.has(edge.target))
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        label: edge.label,
        style: { stroke: edge.relation === 'requires' ? '#5cdbad' : '#435673', strokeWidth: 1.25 },
        labelStyle: { fill: '#9ba8be', fontSize: 9 },
        labelBgStyle: { fill: '#0c1424', fillOpacity: 0.92 },
      })))
  }, [filters, graph, search, setEdges, setNodes])

  const onNodeClick = useCallback((_: MouseEvent, node: FlowNode) => {
    onSelect(node.data.source)
  }, [onSelect])

  return (
    <div className="talent-flow-wrap">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.12}
        maxZoom={1.6}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#28354b" gap={21} size={1} />
        <Controls position="bottom-left" showInteractive={false} />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(node) => kindColors[(node as FlowNode).data.source.kind]}
          maskColor="rgba(5, 10, 21, .68)"
        />
      </ReactFlow>
      <button className="graph-fit-button" onClick={() => void fitView({ padding: 0.16, duration: 360 })}><Maximize size={14} /> Fit graph</button>
    </div>
  )
}

export default function TalentUniversePage() {
  const [graph, setGraph] = useState<TalentGraph | null>(null)
  const [selected, setSelected] = useState<GraphNodeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<GraphFilters>({ category: '', department: '', academicYear: '' })

  const loadGraph = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setLoading(true)
      setError('')
    }
    try {
      setGraph(await getTalentGraph())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the talent network.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getTalentGraph().then((data) => {
      if (active) setGraph(data)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load the talent network.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const values = useMemo(() => {
    const nodes = graph?.nodes ?? []
    return {
      categories: [...new Set(nodes.filter((node) => node.kind === 'skill').map((node) => node.category).filter((value): value is string => Boolean(value)))].sort(),
      departments: [...new Set(nodes.filter((node) => node.kind === 'student').map((node) => node.department).filter((value): value is string => Boolean(value)))].sort(),
      years: [...new Set(nodes.filter((node) => node.kind === 'student').map((node) => node.academic_year).filter((value): value is string => Boolean(value)))].sort(),
    }
  }, [graph])

  const relationships = selected && graph
    ? graph.edges.filter((edge) => edge.source === selected.id || edge.target === selected.id).map((edge) => ({
      ...edge,
      related: graph.nodes.find((node) => node.id === (edge.source === selected.id ? edge.target : edge.source)),
    }))
    : []
  const searchHasNoMatches = Boolean(search.trim() && graph && !graph.nodes.some((node) =>
    node.name.toLowerCase().includes(search.trim().toLowerCase()),
  ))

  return (
    <div className="talent-module-page">
      <section className="talent-page-heading">
        <div><p className="module-eyebrow"><Network size={13} /> SIGNATURE FEATURE</p><h1>Talent Universe</h1><p>Explore the living map of people, skills, projects, and interests in your network.</p></div>
        <span className="data-source-pill"><span />{graph?.data_source ?? 'Connecting to demo data'}</span>
      </section>

      <section className="graph-stat-strip">
        {(['student', 'skill', 'project', 'interest'] as const).map((kind) => (
          <div className={`graph-stat graph-stat-${kind}`} key={kind}><span className="graph-stat-dot" /><strong>{graph?.nodes.filter((node) => node.kind === kind).length ?? '—'}</strong><small>{{ student: 'Students', skill: 'Skills', project: 'Projects', interest: 'Interests' }[kind]}</small></div>
        ))}
        <span className="graph-edge-count"><Network size={14} /> {graph?.edges.length ?? '—'} relationships</span>
      </section>

      <section className="graph-explorer panel">
        <div className="graph-toolbar">
          <label className="talent-search"><Search size={16} /><input placeholder="Search students, skills, projects..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>↵</kbd></label>
          <div className="graph-filters">
            <select aria-label="Filter by skill category" value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}><option value="">All skill categories</option>{values.categories.map((value) => <option key={value}>{value}</option>)}</select>
            <select aria-label="Filter by department" value={filters.department} onChange={(event) => setFilters({ ...filters, department: event.target.value })}><option value="">All departments</option>{values.departments.map((value) => <option key={value}>{value}</option>)}</select>
            <select aria-label="Filter by academic year" value={filters.academicYear} onChange={(event) => setFilters({ ...filters, academicYear: event.target.value })}><option value="">All years</option>{values.years.map((value) => <option key={value}>{value}</option>)}</select>
            {(search || filters.category || filters.department || filters.academicYear) && <button className="clear-filter-button" onClick={() => { setSearch(''); setFilters({ category: '', department: '', academicYear: '' }); setSelected(null) }}><X size={14} /> Clear</button>}
          </div>
        </div>

        <div className="graph-legend">
          <span><i className="legend-dot student" /> Students</span><span><i className="legend-dot skill" /> Skills</span><span><i className="legend-dot project" /> Projects</span><span><i className="legend-dot interest" /> Interests</span><span className="legend-explain"><Layers3 size={13} /> Select a node to inspect its connections</span>
        </div>

        {loading ? <div className="graph-loading"><LoaderCircle size={22} className="spin" /> Mapping the demo talent network…</div>
          : error ? <div className="module-error"><AlertCircle size={21} /><strong>Talent graph unavailable</strong><p>{error}</p><button className="talent-button" onClick={() => void loadGraph(true)}>Retry</button></div>
            : graph?.nodes.length ? (
              <div className="graph-content">
                <div className="graph-canvas">
                  {searchHasNoMatches ? <div className="graph-no-results"><Search size={23} /><strong>No matching node</strong><span>Try a student, skill, or project name from the demo network.</span></div>
                    : <ReactFlowProvider><TalentGraphCanvas graph={graph} filters={filters} search={search} onSelect={setSelected} /></ReactFlowProvider>}
                </div>
                <aside className={`graph-detail-panel ${selected ? 'detail-visible' : ''}`}>
                  <div className="detail-heading"><div><p className="section-overline">NODE DETAILS</p><h2>{selected?.name ?? 'Explore a connection'}</h2></div><button aria-label="Close node details" onClick={() => setSelected(null)}><X size={16} /></button></div>
                  {selected ? (
                    <>
                      <span className={`node-kind-chip chip-${selected.kind}`}>{selected.kind}</span>
                      {selected.kind === 'student' && <div className="node-detail-section"><p>{selected.department} · {selected.academic_year}</p><p>Availability: {selected.availability}</p>{selected.skills?.length ? <div className="node-skill-list">{selected.skills.map((skill) => <span key={skill.name}>{skill.name}<i>{skill.proficiency}/5</i></span>)}</div> : null}{selected.interests?.length ? <div className="node-interest-list">{selected.interests.map((interest) => <span key={interest}>{interest}</span>)}</div> : null}</div>}
                      {selected.kind === 'project' && <div className="node-detail-section"><p>{selected.category} · {selected.is_demo ? 'Demo project' : 'Guest project'}</p><p>{selected.description}</p><div className="node-skill-list">{selected.required_skills?.map((skill) => <span key={skill.name}>{skill.name}<i>{Math.round(skill.importance * 100)}% priority</i></span>)}</div></div>}
                      {selected.kind === 'skill' && <div className="node-detail-section"><p>Category: {selected.category}</p><p>Students connected to this skill and projects that require it are shown in the graph.</p></div>}
                      {selected.kind === 'interest' && <div className="node-detail-section"><p>Students connected to this shared interest are shown in the graph.</p></div>}
                      <div className="relationship-list"><h3>Relationships <span>{relationships.length}</span></h3>{relationships.length ? relationships.map((item) => <div key={item.id}><span className="relationship-arrow">↔</span><span><strong>{item.related?.name ?? 'Related node'}</strong><small>{item.label}</small></span></div>) : <p>No relationships are available for this node.</p>}</div>
                    </>
                  ) : <div className="detail-empty"><Network size={24} /><p>Click a student, skill, project, or interest node to see its connections and details.</p></div>}
                </aside>
              </div>
            ) : <div className="module-empty"><Network size={23} /><strong>No talent data yet</strong><p>Profiles and skill relationships will appear here once they are added to the workspace.</p></div>}
      </section>
    </div>
  )
}
