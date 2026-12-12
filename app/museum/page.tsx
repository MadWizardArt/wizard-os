"use client";

import { useEffect, useState } from "react";
import { MUSE_BY_ID, MUSE_DIRECTORY } from "../../lib/museum-directory";
import type { MuseId } from "../../lib/museum";
import styles from "./museum.module.css";
import polish from "./MuseumPolish.module.css";
import transitions from "./MuseumTransitions.module.css";
import MuseRoom from "./MuseRoom";
import CouncilChamber from "./CouncilChamber";
import Salon from "./Salon";
import Cabinet from "./Cabinet";
import GrottoGate from "./GrottoGate";

type MuseumMode = "hall" | "chamber" | "council" | "cabinet";

export default function MuseumPage() {
  const [mode, setMode] = useState<MuseumMode>("hall");
  const [selectedId, setSelectedId] = useState<MuseId>("novy");
  const [consultMuse, setConsultMuse] = useState<MuseId | undefined>();

  const selected = MUSE_BY_ID[selectedId];
  const viewClass = mode === "hall"
    ? transitions.hallView
    : mode === "chamber"
      ? transitions.chamberView
      : transitions.councilView;
  const viewKey = mode === "chamber" ? `${mode}-${selectedId}` : mode;

  useEffect(() => {
    const savedMuse = localStorage.getItem("wizard-os-museum-selected-muse") as MuseId | null;
    if (savedMuse && MUSE_BY_ID[savedMuse]) setSelectedId(savedMuse);
  }, []);

  const chooseMuse = (id: MuseId) => {
    setSelectedId(id);
    localStorage.setItem("wizard-os-museum-selected-muse", id);
  };

  const enterChamber = (id: MuseId) => {
    chooseMuse(id);
    setMode("chamber");
  };

  const openCouncil = (id?: MuseId) => { setConsultMuse(id); setMode("council"); };

  return (
    <main className={`${styles.page} ${transitions.page}`} data-palette={selected.palette}>
      <div className={styles.atmosphere} />
      <section className={`${styles.shell} ${polish.shell}`}>
        <header className={`${styles.topbar} ${polish.topbar}`}>
          <a className={styles.backLink} href="/">← Wizard OS</a>
          <div className={`${styles.titleBlock} ${polish.titleBlock}`}>
            <p className={styles.kicker}>NINE MUSES · ONE SHARED WORLD</p>
            <h1>The Museum</h1>
            <p>Nine rooms, many perspectives. A sanctuary for imagination and discovery.</p>
          </div>
          <div className={polish.gatewayCluster}>
            <GrottoGate />
          </div>
        </header>

        <nav className={`${styles.museumNav} ${polish.museumNav}`} aria-label="Museum rooms">
          <button className={mode === "hall" ? styles.navActive : ""} onClick={() => setMode("hall")}>Council Chamber</button>
          <button className={mode === "chamber" ? styles.navActive : ""} onClick={() => setMode("chamber")}>{selected.name}&apos;s Profile</button>
          <button className={mode === "council" ? styles.navActive : ""} onClick={() => openCouncil()}>Convene Council</button>
          <button className={mode === "cabinet" ? styles.navActive : ""} onClick={() => setMode("cabinet")}>Cabinet of Wonders</button>
        </nav>


        <div key={viewKey} className={`${transitions.view} ${viewClass}`}>
          {mode === "hall" && <CouncilChamber onEnter={enterChamber} onCouncil={() => openCouncil()} />}

          {mode === "chamber" && (
            <>
              <nav className={`${styles.roomSwitcher} ${transitions.roomSwitcher}`} aria-label="Visit another Muse">
                {MUSE_DIRECTORY.map((muse) => <button key={muse.id} aria-pressed={selectedId === muse.id} onClick={() => enterChamber(muse.id)}>{muse.name}</button>)}
              </nav>

              <MuseRoom muse={selected} onCouncil={() => openCouncil()} onConsult={() => openCouncil(selected.id)} />


            </>
          )}

          {mode === "council" && <Salon key={consultMuse ?? "council"} initialMuse={consultMuse}/>}
          {mode === "cabinet" && <Cabinet/>}
        </div>

        <footer className={`${styles.footerNote} ${polish.footerNote}`}>
          <span>THE MUSEUM</span>
          <p>Character · Curiosity · Imagination. <a href="/museum/intelligence">Intelligence archive</a> · <a href="/museum/agency">Agency archive</a></p>
        </footer>
      </section>
    </main>
  );
}
