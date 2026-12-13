import type {MuseId} from "../../lib/museum";
import {MUSE_LENSES} from "../../lib/museum-exhibits";
import styles from "./Exhibits.module.css";
export default function AllegoryPortrait({id}:{id:MuseId}){
 const cell=MUSE_LENSES[id].cell;
 return <span aria-hidden="true" className={styles.portrait} style={{backgroundPosition:`${cell%3*50}% ${Math.floor(cell/3)*50}%`}}/>;
}
