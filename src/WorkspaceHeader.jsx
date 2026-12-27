import { Button } from './ui/neobrutalism/button';
export default function WorkspaceHeader({ manual = false, onSwitch, disabled, children }) {
  const modes = ['Camera design', 'Manual workspace'];
  return <header className="workbar">
    <strong className="wordmark">Hardware Project Builder</strong>
    <div className="bar-tools">{children}
      <nav aria-label="Workspace" className="mode-switch">
        {modes.map((name, i) => (i === Number(manual)
          ? <Button render={<span />} key={name} variant="noShadow" aria-current="page">{name}</Button>
          : <Button variant="neutral" type="button" key={name} disabled={disabled} onClick={onSwitch}>{name}</Button>))}
      </nav>
    </div>
  </header>;
}
