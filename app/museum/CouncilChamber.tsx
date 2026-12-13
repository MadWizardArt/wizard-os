"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import type { MuseDirectoryEntry } from "../../lib/museum-directory";
import type { MuseId } from "../../lib/museum";
import { MUSE_BY_ID } from "../../lib/museum-directory";
import { MUSE_LENSES } from "../../lib/museum-exhibits";
import AllegoryPortrait from "./AllegoryPortrait";
import styles from "./CouncilChamber.module.css";
import polish from "./CouncilChamberPolish.module.css";
import systemPortal from "./CouncilSystemsPortal.module.css";
import presenceStyles from "./MusePresence.module.css";
import { deriveDefaultPresence } from "./useMusePresence";

type CouncilChamberProps = {
  onEnter: (id: MuseId) => void;
  onCouncil: () => void;
};

// Key the composition by identity so directory reordering cannot move a Muse.
const POSITIONS: Record<MuseId, readonly [number, number]> = {
  callista: [50, 84],
  aurelia: [78, 20],
  lyra: [91.5, 38],
  cleo: [86, 65],
  melina: [69, 80],
  seraphine: [31, 80],
  tessa: [14, 65],
  thalia: [8.5, 38],
  novy: [22, 20],
};

const PORTAL_ORDER: MuseId[] = ["callista", "aurelia", "lyra", "cleo", "melina", "seraphine", "tessa", "thalia", "novy"];
const PORTAL_MUSES = PORTAL_ORDER.map((id) => MUSE_BY_ID[id]);

function MusePortal({ muse, index, onEnter }: {
  muse: MuseDirectoryEntry;
  index: number;
  onEnter: (id: MuseId) => void;
}) {
  const [x, y] = POSITIONS[muse.id];
  const style = {
    "--portal-x": `${x}%`,
    "--portal-y": `${y}%`,
    "--portal-delay": `${index * -0.7}s`,
  } as CSSProperties;
  // Keep the ambient artwork without live operational status indicators.
  const presence = deriveDefaultPresence(false);

  return (
    <button
      className={`${styles.portal} ${polish.portal}`}
      style={style}
      data-muse={muse.id}
      data-palette={muse.palette}
      data-presence={presence}

      onClick={() => onEnter(muse.id)}
      aria-label={`Meet ${muse.name}, ${MUSE_LENSES[muse.id].lens}`}
    >
      <span className={`${styles.arch} ${polish.arch}`} aria-hidden="true">
        <span className={`${styles.roomWindow} ${polish.roomWindow}`}><AllegoryPortrait id={muse.id}/></span>
        <span className={`${presenceStyles.portalHalo} ${presenceStyles[presence]}`} />
        <span className={styles.portalShade} />
        <span className={styles.lintel}>{muse.symbol}</span>
      </span>
      <span className={`${styles.nameplate} ${polish.nameplate}`}>
        <strong>{muse.name}</strong>
        <small>{MUSE_LENSES[muse.id].lens}</small>
      </span>
    </button>
  );
}

export default function CouncilChamber({ onEnter, onCouncil }: CouncilChamberProps) {
  const [systemsOpen, setSystemsOpen] = useState(false);

  return (
    <section className={`${styles.chamber} ${polish.chamber}`} aria-label="Council Chamber">
      <div className={`${styles.vault} ${polish.vault}`} aria-hidden="true" />
      <div className={styles.stars} aria-hidden="true" />
      <div className={styles.floor} aria-hidden="true" />
      <div className={styles.centralGlow} aria-hidden="true" />

      <div className={polish.centerpiece} aria-hidden="true">
        <Image
          src="/museum/council-centerpiece-clean.png"
          alt=""
          width={938}
          height={1677}
          sizes="(max-width: 1200px) 220px, 550px"
        />
      </div>

      <div className={`${styles.dais} ${polish.dais}`} onKeyDown={(event) => {
        if (event.key === "Escape") {
          setSystemsOpen(false);
          event.currentTarget.querySelector("button")?.focus();
        }
      }}>
        <button
          type="button"
          className={`${styles.seal} ${polish.seal} ${systemPortal.sealButton}`}
          aria-expanded={systemsOpen}
          aria-controls="museum-systems-portal"
          aria-label={systemsOpen ? "Close Council table portal" : "Open Council table portal"}
          title="Council table"
          onClick={() => setSystemsOpen((current) => !current)}
        >
          ✦
        </button>
        <nav
          id="museum-systems-portal"
          className={`${systemPortal.menu} ${polish.systemsMenu} ${systemsOpen ? systemPortal.menuOpen : ""}`}
          aria-label="Council table"
          aria-hidden={!systemsOpen}
        >

          <button type="button" tabIndex={systemsOpen ? 0 : -1} onClick={onCouncil}>Convene Council</button>

        </nav>
        <p className={`${systemPortal.hint} ${systemsOpen ? systemPortal.hintOpen : ""}`}>{systemsOpen ? "Enter the Council" : "Council table"}</p>
      </div>

      <div className={`${styles.portalRing} ${polish.portalRing}`}>
        {PORTAL_MUSES.map((muse, index) => (
          <MusePortal
            key={muse.id}
            muse={muse}
            index={index}
            onEnter={onEnter}
          />
        ))}
      </div>

      <div className={styles.inscription} aria-hidden="true">
        <span>ARCHITECTURE</span><span>STRATEGY</span><span>BEAUTY</span><span>STORY</span><span>MEMORY</span><span>RISK</span><span>MEANING</span><span>LIFE</span><span>PLAY</span>
      </div>
    </section>
  );
}
