export default function WorkspaceHeader({ manual = false, onSwitch, disabled, children }) {
  const modes = ['Camera design', 'Manual workspace'];
  return <header className="workbar">
    <strong className="wordmark"><i aria-hidden="true" />Hardware Project Builder</strong>
    <div className="bar-tools">{children}
      <nav aria-label="Workspace" className="mode-switch">
        {modes.map((name, i) => (i === Number(manual)
          ? <span key={name} aria-current="page">{name}</span>
          : <button type="button" key={name} disabled={disabled} onClick={onSwitch}>{name}</button>))}
      </nav>
    </div>
  </header>;
}
