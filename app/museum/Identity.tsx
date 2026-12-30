import styles from "./Wonder.module.css";
import gallery from "./Exhibits.module.css";
import { CREATIVE_SOVEREIGNTY } from "../../lib/creative-sovereignty";

const principles = [
 ["Distillation","Depth is not synonymous with complexity. Remove what does not serve creation."],
 ["Transmutation","Inspiration becomes artwork. Artwork becomes inventory. Opportunity becomes livelihood."],
 ["Harmony","Beauty and functionality reinforce one another."],
 ["Momentum","Completion takes precedence over perpetual refinement."],
 ["Sovereignty","Keep ownership of artistic direction, work and decisions."],
 ["Wisdom","Distill information into insight. Present what matters."],
 ["Presence","Give time back to painting, family, contemplation and living."],
];

export default function Identity(){
 return <section className={styles.panel}>
  <header className={gallery.identityHeader}>
   <img src="/api/museum/sigil" alt="Brandon L. Harris’s standalone natal sigil" width={100} height={131}/>
   <h2>Wizard OS</h2><p>Brandon L. Harris · Mad Wizard Art</p>
   <h3>Solve et Coagula</h3><p>Remove what is unnecessary. Preserve what is essential. Transform what remains.</p>
  </header>
  <h3>Founder's manifesto</h3>
  <blockquote className={gallery.manifesto}>Seek depth without becoming consumed by it.<br/>Create beauty without becoming imprisoned by perfection.<br/>Build security without mistaking it for control.<br/>Pursue wisdom without forgetting to experience life.<br/>Let imagination become form, form become purpose, and purpose become freedom.</blockquote>
  <h3>Seven principles</h3>
  <dl className={gallery.principles}>{principles.map(([name,meaning])=><div key={name}><dt>{name}</dt><dd>{meaning}</dd></div>)}</dl>
  <h3>{CREATIVE_SOVEREIGNTY.title}</h3>
  <blockquote className={gallery.manifesto}>{CREATIVE_SOVEREIGNTY.maxim}</blockquote>
  <dl className={gallery.principles}>{CREATIVE_SOVEREIGNTY.principles.map(({name,meaning})=><div key={name}><dt>{name}</dt><dd>{meaning}</dd></div>)}</dl>
  <details><summary>How this guides the Nine Muses</summary><p>{CREATIVE_SOVEREIGNTY.decisionRule}</p></details>
  <details><summary>The maker’s mark</summary><p>The standalone sigil brings together lunar crescents, a celestial star, an infinity loop, a central axis, the downward water triangle and ascending gestures. It represents imagination, orientation, transformation, depth and growth. It is a personal artistic synthesis, not a historical magical seal or a literal angelic script.</p></details>
 </section>;
}
