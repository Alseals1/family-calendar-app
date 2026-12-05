"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FAMILY_COPY } from "@/lib/copy";
import type { ChildView } from "@/lib/family/queries";
import { ChildForm } from "./child-form";
import { ChildRow } from "./child-row";
import { RULED_LIST_CLASS, SECTION_HEADING_CLASS } from "@/components/layout/section";

/** The family's children, with Add. Any adult may add, edit and delete (PRD FAM-4). */
export function ChildrenSection({ familyId, childProfiles }: { familyId: string; childProfiles: ChildView[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="children-heading">
      <h2 id="children-heading" className={SECTION_HEADING_CLASS}>
        {FAMILY_COPY.childrenHeading}
      </h2>
      {childProfiles.length > 0 ? (
        <ul className={RULED_LIST_CLASS}>
          {childProfiles.map((child) => (
            <ChildRow key={child.id} familyId={familyId} child={child} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{FAMILY_COPY.childrenEmpty}</p>
      )}
      {adding ? (
        <ChildForm familyId={familyId} onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
      ) : (
        <Button type="button" variant="outline" className="self-start" onClick={() => setAdding(true)}>
          {FAMILY_COPY.addChild}
        </Button>
      )}
    </section>
  );
}
