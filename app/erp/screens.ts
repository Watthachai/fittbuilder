import type { ComponentType } from "react";
import type { ReceiptReader } from "@/demo/modules/ex/reader";
import PaScreen from "@/demo/modules/pa/screen";
import OmScreen from "@/demo/modules/om/screen";
import TmScreen from "@/demo/modules/tm/screen";
import PyScreen from "@/demo/modules/py/screen";
import MmScreen from "@/demo/modules/mm/screen";
import PpScreen from "@/demo/modules/pp/screen";
import SdScreen from "@/demo/modules/sd/screen";
import WmScreen from "@/demo/modules/wm/screen";
import FiScreen from "@/demo/modules/fi/screen";
import CoScreen from "@/demo/modules/co/screen";
import ExScreen from "@/demo/modules/ex/screen";
import ExaScreen from "@/demo/modules/exa/screen";
import ImsScreen from "@/demo/modules/ims/screen";
import QmScreen from "@/demo/modules/qm/screen";
import EmScreen from "@/demo/modules/em/screen";
import CtScreen from "@/demo/modules/ct/screen";
import IatfScreen from "@/demo/modules/iatf/screen";
import TpmScreen from "@/demo/modules/tpm/screen";
import SlScreen from "@/demo/modules/sl/screen";
import PuScreen from "@/demo/modules/pu/screen";
import IvScreen from "@/demo/modules/iv/screen";
import PeScreen from "@/demo/modules/pe/screen";
import PrScreen from "@/demo/modules/pr/screen";
import LvScreen from "@/demo/modules/lv/screen";
import ChScreen from "@/demo/modules/ch/screen";

/** The same components the WebContainer build gets as text. */
/** What a screen may be handed: which capability to show, and a way to move to another. */
export type ScreenProps = {
  section?: string;
  onOpenSection?: (index: number) => void;
  /** Reads a receipt through the product's own route (the expense module); a project's preview uses the module's reader. */
  readReceipt?: ReceiptReader;
};

export const SCREENS: Record<string, ComponentType<ScreenProps>> = {
  pa: PaScreen,
  om: OmScreen,
  tm: TmScreen,
  py: PyScreen,
  mm: MmScreen,
  pp: PpScreen,
  sd: SdScreen,
  wm: WmScreen,
  fi: FiScreen,
  co: CoScreen,
  ex: ExScreen,
  exa: ExaScreen,
  ims: ImsScreen,
  qm: QmScreen,
  em: EmScreen,
  ct: CtScreen,
  iatf: IatfScreen,
  tpm: TpmScreen,
  sl: SlScreen,
  pu: PuScreen,
  iv: IvScreen,
  pe: PeScreen,
  pr: PrScreen,
  lv: LvScreen,
  ch: ChScreen,
};
