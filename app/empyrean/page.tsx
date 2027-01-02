import type { Metadata } from "next";
import Empyrean from "./Empyrean";

export const metadata: Metadata = {title:"The Empyrean",robots:{index:false,follow:false}};
export default function EmpyreanPage() { return <Empyrean/>; }
