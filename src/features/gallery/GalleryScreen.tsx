import {
  BigButton,
  Group,
  IconButton,
  Screen,
  TopBar,
} from "../../ui/controls";
import styles from "./GalleryScreen.module.css";

type GalleryScreenProps = {
  onDraw: () => void;
  onOpenPlay: () => void;
};

/** The list of saved works. Saving and the list itself arrive in plan phase 4. */
export function GalleryScreen({ onDraw, onOpenPlay }: GalleryScreenProps) {
  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton icon="back" label="おえかきに もどる" onPress={onDraw} />
        </Group>
        <h1 className={styles.title}>さくひんばこ</h1>
        <Group>
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
        </Group>
      </TopBar>
      <div className={styles.body} />
      <BigButton icon="plus" label="あたらしく かく" onPress={onDraw} />
    </Screen>
  );
}
