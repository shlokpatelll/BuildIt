import { useEffect, useRef } from 'react';
import { Button } from './ui/neobrutalism/button';
import { Stepper, StepperItem, StepperTrigger, StepperIndicator, StepperSeparator } from './ui/origin/stepper';

export default function BuildControls({ steps, index, setIndex, onReplay, onExit }) {
  const done = index === steps.length;
  const strip = useRef(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-current="step"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }, [index]);
  return <section className="build-controls">
    <div className="step-strip" ref={strip}>
      <Stepper value={index+1} onValueChange={value => setIndex(value-1)} aria-label="Assembly sequence">
        {steps.map((step,i) => <StepperItem key={i} step={i+1}>
          <StepperTrigger aria-label={'Step '+(i+1)+': '+step.title} aria-current={i===index?'step':undefined}><StepperIndicator /></StepperTrigger>
          {i<steps.length-1 && <StepperSeparator />}
        </StepperItem>)}
      </Stepper>
    </div>
    <div className="action-copy" aria-live="polite" key={index}>
      <small>{done ? steps.length+' steps completed' : 'Step '+(index+1)+' of '+steps.length}</small>
      <h3>{done ? 'Assembly complete' : steps[index].title}</h3>
      {!done && <p>{steps[index].instruction}</p>}
    </div>
    <footer>
      <Button variant="neutral" disabled={index===0} onClick={() => setIndex(index-1)}>Previous</Button>
      {!done && <Button variant="neutral" onClick={onReplay}>Replay action</Button>}
      <Button onClick={done ? onExit : () => setIndex(index+1)}>{done ? 'Return to design' : index===steps.length-1 ? 'Finish build' : 'Next step'}</Button>
    </footer>
  </section>;
}
