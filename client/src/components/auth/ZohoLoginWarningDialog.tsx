"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const ZOHO_LOGIN_WARNING_MESSAGE =
  "Before proceeding, please log in to your Zoho account first. Otherwise, it may throw an error or your email ID could be blocked.";

type ZohoLoginWarningDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function ZohoLoginWarningDialog({
  open,
  onOpenChange,
  onConfirm,
}: ZohoLoginWarningDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md bg-white">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-gray-900">
            Zoho account required
          </AlertDialogTitle>
          <AlertDialogDescription className="text-gray-600">
            {ZOHO_LOGIN_WARNING_MESSAGE}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-gradient-to-r from-[#0a4d8f] to-[#1565b5] hover:from-[#0a4d8f] hover:to-[#0d5aa7] text-white"
          >
            Continue
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
