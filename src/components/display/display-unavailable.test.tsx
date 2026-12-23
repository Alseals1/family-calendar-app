import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DisplayUnavailable } from "./display-unavailable";

describe("DisplayUnavailable", () => {
  it("says only that the link no longer works", () => {
    const { container } = render(<DisplayUnavailable />);
    expect(container.textContent).toBe(
      "This display link no longer works. Ask an adult to create a new one in Settings.",
    );
  });
});
