import { Group, IconButton, Screen, TopBar } from "../../ui/controls";

type PlayScreenProps = {
  onBack: () => void;
};

/** The plaza where several solids are placed. Arrives in plan phase 5. */
export function PlayScreen({ onBack }: PlayScreenProps) {
  return (
    <Screen variant="scene">
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
      </TopBar>
    </Screen>
  );
}
