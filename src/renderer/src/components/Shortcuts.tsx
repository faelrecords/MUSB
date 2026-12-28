import { useEffect, useState } from 'react'
import { AppWindow, Chrome, File, Folder, Folders, Gauge, Globe2, Layers3, Pencil, Play, Plus, Settings2, Trash2, X } from 'lucide-react'
import type {
  AppSnapshot,
  ChromeProfile,
  DisplayOption,
  ShortcutGroup,
  FolderOpenMode,
  ShortcutDraft,
  ShortcutItem,
  ShortcutKind
} from '../../../shared/types'
import { Modal, Toggle } from './Common'

function ShortcutIcon({ item, onClick }: { item: ShortcutItem; onClick(): void }) {
  const KindIcon = item.kind === 'workspace' ? Layers3 : item.kind === 'url' ? Globe2 : item.kind === 'chrome-profile' ? Chrome : item.kind === 'folder-set' ? Folders : item.kind === 'folder' ? Folder : item.kind === 'file' ? File : AppWindow
  return (
    <button className="shortcut-icon" onClick={onClick} title={item.name}>
      {item.iconDataUrl ? <img src={item.iconDataUrl} alt="" /> : <KindIcon size={20} />}
      <span>{item.name}</span>
    </button>
  )
}

export function LauncherCard({ state, onState, onToast, onAdd, onEdit }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onAdd(): void; onEdit(item: ShortcutItem): void }) {
  const [query, setQuery] = useState('')
  const [groupId, setGroupId] = useState('all')
  const [managing, setManaging] = useState(false)
  const open = async (id: string) => {
    const result = await window.musb.openShortcut(id)
    if (!result.ok) onToast(result.error || 'Não foi possível abrir o atalho.')
  }
  useEffect(() => { if (groupId !== 'all' && groupId !== '' && !state.shortcutGroups.some(group => group.id === groupId)) setGroupId('all') }, [state.shortcutGroups, groupId])
  const items = state.shortcuts.filter(item => (groupId === 'all' || (item.groupId || '') === groupId) && item.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))
  const workspaces = items.filter(item => item.kind === 'workspace')
  const shortcuts = items.filter(item => item.kind !== 'workspace')
  return <section className="card" id="shortcuts">
    <div className="section-heading"><span><Gauge size={16} /> Atalhos rápidos</span><button className="text-action" onClick={onAdd}><Plus size={14} /> Adicionar</button></div>
    <input className="library-search" type="search" aria-label="Buscar atalhos" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar atalhos…" />
    <div className="group-chips" role="group" aria-label="Filtrar grupo de atalhos"><button className={groupId === 'all' ? 'active' : ''} onClick={() => setGroupId('all')}>Todos</button><button className={groupId === '' ? 'active' : ''} onClick={() => setGroupId('')}>Sem grupo</button>{state.shortcutGroups.map(group => <button key={group.id} className={groupId === group.id ? 'active' : ''} onClick={() => setGroupId(group.id)}>{group.name}</button>)}<button className="manage-groups" onClick={() => setManaging(true)}><Settings2 size={12} /> Grupos</button></div>
    {!!workspaces.length && <div className="workspace-list">{workspaces.map(item => <div className="workspace-row" key={item.id}><button onClick={() => void open(item.id)}><Layers3 size={18} /><span><strong>{item.name}</strong><small>{item.workspaceItemIds?.length || 0} itens</small></span><Play size={14} /></button><button onClick={() => onEdit(item)} aria-label={`Editar ${item.name}`} title="Editar"><Pencil size={13} /></button></div>)}</div>}
    <div className="shortcut-list shortcut-grid">{shortcuts.map(item => <div className="shortcut-row shortcut-tile" key={item.id}><ShortcutIcon item={item} onClick={() => void open(item.id)} /><div className="row-actions"><button onClick={() => onEdit(item)} aria-label={`Editar ${item.name}`} title="Editar"><Pencil size={13} /></button></div></div>)}</div>
    {!items.length && <div className="empty-state small"><span>{state.shortcuts.length ? 'Nenhum atalho neste filtro.' : 'Adicione seus aplicativos, pastas e sites.'}</span></div>}
    {managing && <GroupManager state={state} onState={onState} onToast={onToast} onClose={() => setManaging(false)} />}
  </section>
}

function GroupManager({ state, onState, onToast, onClose }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onClose(): void }) {
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (remove = false) => {
    setBusy(true)
    try {
      onState(await (remove ? window.musb.removeShortcutGroup(id) : window.musb.saveShortcutGroup(id || null, name)))
      setId(''); setName('')
    } catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  return <Modal title="Grupos de atalhos" onClose={onClose}><form onSubmit={event => { event.preventDefault(); void run() }}>
    <label>Grupo<select value={id} onChange={event => { setId(event.target.value); setName(state.shortcutGroups.find(group => group.id === event.target.value)?.name || '') }}><option value="">Criar novo grupo</option>{state.shortcutGroups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
    <label>Nome<input required maxLength={40} value={name} onChange={event => setName(event.target.value)} /></label>
    <button className="primary-action" disabled={busy || !name.trim()}>{id ? 'Renomear' : 'Criar grupo'}</button>
    {id && <><p className="hint">Ao excluir o grupo, seus atalhos ficam em “Sem grupo”.</p><button className="danger-action" type="button" disabled={busy} onClick={() => void run(true)}>Excluir grupo</button></>}
  </form></Modal>
}

export function ShortcutDialog({ groups, shortcuts, displays, initial, onClose, onSave, onDelete }: { groups: ShortcutGroup[]; shortcuts: ShortcutItem[]; displays: DisplayOption[]; initial: ShortcutItem | null; onClose(): void; onSave(draft: ShortcutDraft): Promise<void>; onDelete?(): Promise<void> }) {
  const [draft, setDraft] = useState<ShortcutDraft>(initial ? { groupId: initial.groupId || null, name: initial.name, kind: initial.kind, target: initial.target, chromeProfile: initial.chromeProfile || null, displayId: initial.displayId || null, reuseExisting: initial.reuseExisting ?? true, targets: initial.targets || [], workspaceItemIds: initial.workspaceItemIds || [], folderOpenMode: initial.folderOpenMode || 'reuse-tab' } : { name: '', kind: 'app', target: '', chromeProfile: null, displayId: null, reuseExisting: true, targets: [], workspaceItemIds: [], folderOpenMode: 'reuse-tab' })
  const [saving, setSaving] = useState(false)
  const [profiles, setProfiles] = useState<ChromeProfile[]>([])
  useEffect(() => { void window.musb.getChromeProfiles().then(setProfiles) }, [])
  const kinds: Array<{ value: ShortcutKind; label: string }> = [{ value: 'workspace', label: 'Workspace (conjunto de atalhos)' }, { value: 'app', label: 'Aplicativo' }, { value: 'chrome-profile', label: 'Perfil do Google Chrome' }, { value: 'file', label: 'Arquivo' }, { value: 'folder', label: 'Pasta' }, { value: 'folder-set', label: 'Conjunto de pastas' }, { value: 'url', label: 'Site' }]
  const browse = async () => {
    if (draft.kind === 'url' || draft.kind === 'chrome-profile' || draft.kind === 'workspace') return
    if (draft.kind === 'folder-set') {
      const selected = await window.musb.pickShortcutFolders()
      if (selected.length) {
        const targets = Array.from(new Set([...(draft.targets || []), ...selected.map((item) => item.target)]))
        setDraft((current) => ({ ...current, targets, target: targets[0] || '', name: current.name || 'Pastas de trabalho' }))
      }
      return
    }
    const selected = await window.musb.pickShortcutTarget(draft.kind)
    if (selected) setDraft((current) => ({ ...current, target: selected.target, name: current.name || selected.suggestedName }))
  }
  return (
    <Modal title={initial ? 'Editar atalho' : 'Novo atalho'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(draft).finally(() => setSaving(false)) }}>
        <label>Tipo<select value={draft.kind} onChange={(event) => {
          const kind = event.target.value as ShortcutKind
          const profile = kind === 'chrome-profile' ? profiles[0] : null
          setDraft({ ...draft, kind, target: kind === 'workspace' ? 'workspace' : profile?.directory || '', name: profile?.name || draft.name, chromeProfile: null, targets: [], workspaceItemIds: [] })
        }}>{kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select></label>
        <label>Nome<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Nome do atalho" required /></label>
        {draft.kind === 'workspace' ? (
          <fieldset className="workspace-picker"><legend>Itens do workspace</legend>{shortcuts.filter(item => item.kind !== 'workspace' && item.id !== initial?.id).map(item => { const checked = (draft.workspaceItemIds || []).includes(item.id); return <label key={item.id}><input type="checkbox" checked={checked} onChange={() => setDraft(current => ({ ...current, workspaceItemIds: checked ? (current.workspaceItemIds || []).filter(id => id !== item.id) : [...(current.workspaceItemIds || []), item.id] }))} />{item.iconDataUrl ? <img src={item.iconDataUrl} alt="" /> : <AppWindow size={16} />}<span>{item.name}</span></label> })}{!shortcuts.some(item => item.kind !== 'workspace' && item.id !== initial?.id) && <p>Crie atalhos individuais antes de montar um workspace.</p>}</fieldset>
        ) : draft.kind === 'chrome-profile' ? (
          <label>Perfil<select value={draft.target} onChange={(event) => {
            const profile = profiles.find((item) => item.directory === event.target.value)
            setDraft({ ...draft, target: event.target.value, name: draft.name || profile?.name || '' })
          }} required><option value="" disabled>{profiles.length ? 'Selecione um perfil' : 'Nenhum perfil encontrado'}</option>{profiles.map((profile) => <option key={profile.directory} value={profile.directory}>{profile.name} ({profile.directory})</option>)}</select></label>
        ) : draft.kind === 'folder-set' ? (
          <label>Pastas<div className="folder-set-list">{(draft.targets || []).map((target) => <div key={target}><Folder size={14} /><span title={target}>{target}</span><button type="button" onClick={() => setDraft((current) => { const targets = (current.targets || []).filter((item) => item !== target); return { ...current, targets, target: targets[0] || '' } })} title="Remover pasta"><X size={13} /></button></div>)}<button className="add-folder-set" type="button" onClick={() => void browse()}><Plus size={13} /> Adicionar pastas</button></div></label>
        ) : (
          <label>{draft.kind === 'url' ? 'URL' : 'Destino'}<div className="inline-input"><input value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value })} placeholder={draft.kind === 'url' ? 'https://…' : 'Selecione um destino'} required />{draft.kind !== 'url' && <button type="button" onClick={() => void browse()}>Procurar</button>}</div></label>
        )}
        {draft.kind === 'url' && <label>Abrir site com<select value={draft.chromeProfile || ''} onChange={(event) => setDraft({ ...draft, chromeProfile: event.target.value || null })}><option value="">Navegador padrão</option>{profiles.map((profile) => <option key={profile.directory} value={profile.directory}>Chrome · {profile.name}</option>)}</select></label>}
        {(draft.kind === 'folder' || draft.kind === 'folder-set') && <label>Como abrir<select value={draft.folderOpenMode || 'reuse-tab'} onChange={(event) => setDraft({ ...draft, folderOpenMode: event.target.value as FolderOpenMode })}><option value="reuse-tab">Usar aba existente; senão criar aba</option><option value="new-tab">Sempre adicionar nova aba</option><option value="new-window">Sempre abrir nova janela</option></select></label>}
        <label>Grupo<select value={draft.groupId || ''} onChange={event => setDraft({ ...draft, groupId: event.target.value || null })}><option value="">Sem grupo</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
        {draft.kind !== 'workspace' && <label>Monitor<select value={draft.displayId || ''} onChange={(event) => setDraft({ ...draft, displayId: event.target.value || null })}><option value="">Não mover a janela</option>{displays.map((display) => <option key={display.id} value={display.id}>{display.label}{display.primary ? ' (principal)' : ''}</option>)}</select></label>}
        {draft.kind !== 'workspace' && draft.kind !== 'folder' && draft.kind !== 'folder-set' && <Toggle label="Se já estiver aberto, apenas trazer para frente" checked={draft.reuseExisting ?? true} onChange={(value) => setDraft({ ...draft, reuseExisting: value })} />}
        <div className="modal-actions">{onDelete && <button type="button" className="delete-shortcut" onClick={() => void onDelete()}><Trash2 size={13} /> Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !draft.name || !draft.target || (draft.kind === 'folder-set' && !(draft.targets || []).length) || (draft.kind === 'workspace' && !(draft.workspaceItemIds || []).length)}>{saving ? 'Salvando…' : initial ? 'Salvar' : 'Adicionar'}</button></div>
      </form>
    </Modal>
  )
}
