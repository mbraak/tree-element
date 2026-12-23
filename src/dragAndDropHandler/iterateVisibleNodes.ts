import type { Node } from "../node";

interface Options {
  handleAfterOpenFolder: (node: Node, nextNode: Node | null) => void;
  handleClosedFolder: (
    node: Node,
    nextNode: Node | null,
    element: HTMLElement,
  ) => void;
  handleFirstNode: (node: Node) => void;
  handleNode: (node: Node, nextNode: Node | null, element: HTMLElement) => void;

  /*
    override
    return
        - true: continue iterating
        - false: stop iterating
    */
  handleOpenFolder: (node: Node, element: HTMLElement) => boolean;
}

const iterateVisibleNodes = (
  tree: Node,
  {
    handleAfterOpenFolder,
    handleClosedFolder,
    handleFirstNode,
    handleNode,
    handleOpenFolder,
  }: Options,
) => {
  let isFirstNode = true;

  const iterate = (node: Node, nextNode: Node | null): void => {
    let mustIterateInside =
      (node.is_open === true || !node.element) && node.hasChildren();

    let element: HTMLElement | null = null;

    // Is the element visible?
    if (node.element?.offsetParent) {
      element = node.element;

      if (isFirstNode) {
        handleFirstNode(node);
        isFirstNode = false;
      }

      if (!node.hasChildren()) {
        handleNode(node, nextNode, node.element);
      } else if (node.is_open) {
        if (!handleOpenFolder(node, node.element)) {
          mustIterateInside = false;
        }
      } else {
        handleClosedFolder(node, nextNode, element);
      }
    }

    if (!mustIterateInside) {
      return;
    }

    for (const [i, child] of node.children.entries()) {
      iterate(child, node.children[i + 1] ?? null);
    }

    if (node.is_open && element) {
      handleAfterOpenFolder(node, nextNode);
    }
  };

  iterate(tree, null);
};

export default iterateVisibleNodes;
