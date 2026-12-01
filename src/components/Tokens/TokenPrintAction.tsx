import { PrinterIcon, UsbIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  buildThermalTicket,
  closeSerialPort,
  printViaBluetooth,
  printViaSerial,
  thermalErrorKey,
  ThermalTicket,
  ThermalTransport,
} from "@/Utils/escpos";
import { ShortcutBadge } from "@/Utils/keyboardShortcutComponents";
import {
  getSavedTokenLabelFormat,
  printTokenLabel,
  renderTokenLabelHtml,
  saveTokenLabelFormat,
  TOKEN_LABEL_FORMATS,
  TokenLabelFormat,
  TokenPrintData,
} from "@/Utils/tokenLabel";

interface Props {
  data: TokenPrintData;
  buttonClassName?: string;
}

/**
 * Print button for a token.
 *
 * Every option in the menu is a paper size, not a different layout: the label
 * is drawn once and scaled to the stock, so adding a size is one registry
 * entry. The choice is remembered per workstation, which is what a reception
 * desk wants - it always uses the same roll.
 *
 * The thermal submenu bypasses the browser print dialog and writes ESC/POS
 * bytes straight to a roll printer over USB/serial or Bluetooth.
 */
export default function TokenPrintAction({ data, buttonClassName }: Props) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<TokenLabelFormat>(
    getSavedTokenLabelFormat,
  );

  const dateOnly = (data.dateLabel || "").split("·")[0].trim();

  const handlePrint = (next: TokenLabelFormat) => {
    setFormat(next);
    saveTokenLabelFormat(next.id);
    const html = renderTokenLabelHtml(
      { ...data, dateLabel: dateOnly },
      next,
      t("patient_name"),
    );
    printTokenLabel(html, next.widthMm, next.heightMm);
  };

  const handleThermalPrint = async (
    transport: ThermalTransport,
    widthMm: 58 | 80,
  ) => {
    const ticket: ThermalTicket = {
      facilityName: data.facility.name,
      facilityLines: [],
      categoryName: data.categoryName,
      tokenNumber: data.tokenNumber,
      patientName: data.patientName,
      resourceTypeLabel: data.resourceTypeLabel,
      resourceLabel: data.resourceLabel,
      dateLabel: dateOnly,
      qrValue: data.qrValue,
    };

    try {
      const bytes = buildThermalTicket(ticket, widthMm);
      if (transport === "serial") {
        await printViaSerial(bytes);
      } else {
        await printViaBluetooth(bytes);
      }
      toast.success(t("thermal_print_ok", { number: data.tokenNumber }));
    } catch (error) {
      const key = thermalErrorKey(error);
      if (key === "thermal_print_port_busy") {
        toast.error(t(key), {
          description: t("thermal_print_port_busy_help"),
          duration: 12000,
        });
      } else {
        toast.error(t(key));
      }
    }
  };

  const thermalOptions: {
    key: string;
    transport: ThermalTransport;
    widthMm: 58 | 80;
  }[] = [
    { key: "thermal_serial_58", transport: "serial", widthMm: 58 },
    { key: "thermal_serial_80", transport: "serial", widthMm: 80 },
    { key: "thermal_bluetooth_58", transport: "bluetooth", widthMm: 58 },
    { key: "thermal_bluetooth_80", transport: "bluetooth", widthMm: 80 },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={buttonClassName}
          aria-label={t("print_token")}
        >
          <PrinterIcon className="mr-2 size-4" />
          {t("print_token")}
          <ShortcutBadge actionId="print-button" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="font-normal text-gray-600">
          {t("print_token_format")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {TOKEN_LABEL_FORMATS.map((option) => (
          <DropdownMenuItem
            key={option.id}
            onClick={() => handlePrint(option)}
            className={option.id === format.id ? "font-semibold" : undefined}
          >
            {t(option.labelKey, option.label)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <UsbIcon className="mr-2 size-4" />
            {t("thermal_print_menu")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {thermalOptions.map((option) => (
              <DropdownMenuItem
                key={option.key}
                onClick={() =>
                  handleThermalPrint(option.transport, option.widthMm)
                }
              >
                {t(option.key)}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={async () => {
                await closeSerialPort();
                toast.success(t("thermal_port_released"));
              }}
            >
              {t("thermal_release_port")}
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
