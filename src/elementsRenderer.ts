import type { ClassNames } from "./classNames";
import type { FolderIcons } from "./folderOpenState";
import type { GetTree, IsNodeSelected } from "./methodTypes";
import type { Node } from "./node";
import type { IconElement, TreeElementOptions } from "./options";

import { setFolderLiOpenState, setTogglerOpenState } from "./folderOpenState";

// The options the renderer reads: TreeElement passes its options object.
// dragAndDrop, multiSelect and tabIndex are read once; after that they
// change through the setters.
export type ElementsRendererOptions = Pick<
  TreeElementOptions,
  | "ariaLabel"
  | "ariaLabelledBy"
  | "autoEscape"
  | "buttonLeft"
  | "closedIcon"
  | "dragAndDrop"
  | "multiSelect"
  | "onCreateLi"
  | "openedIcon"
  | "rtl"
  | "showEmptyFolder"
  | "tabIndex"
>;

// What the renderer calls on the tree. TreeElement passes itself.
export interface ElementsRendererTree {
  getTree: GetTree;
  isNodeSelected: IsNodeSelected;
  setNodeElement: (element: HTMLElement, node: Node) => void;
}

/* Renders the tree to html.
 *
 * The children of a closed folder are not rendered. They are rendered when
 * the folder is opened, see renderChildren.
 *
 * The elements are created by cloning templates. A template is a fully
 * built <li> or <ul> with everything that is the same for every node
 * (structure, roles, static classes, the toggler icon). Per node only the
 * parts that differ are set: the title, the aria attributes and the
 * selected and loading classes.
 */
export default class ElementsRenderer {
  public icons: FolderIcons;
  private classNames: ClassNames;
  private closedFolderTemplate: HTMLLIElement;
  private dragAndDrop: boolean;
  private groupUlTemplate: HTMLUListElement;
  private htmlElement: HTMLElement;
  private multiSelect: boolean;
  private nodeTemplate: HTMLLIElement;
  private openedFolderTemplate: HTMLLIElement;
  private options: ElementsRendererOptions;
  private rootUlTemplate: HTMLUListElement;
  private tabIndex?: number;
  private tree: ElementsRendererTree;

  constructor(
    tree: ElementsRendererTree,
    htmlElement: HTMLElement,
    classNames: ClassNames,
    options: ElementsRendererOptions,
  ) {
    this.classNames = classNames;
    this.dragAndDrop = options.dragAndDrop;
    this.htmlElement = htmlElement;
    this.multiSelect = options.multiSelect;
    this.options = options;
    this.tabIndex = options.tabIndex;
    this.tree = tree;
    this.icons = {
      closed: this.createButtonElement(options.closedIcon ?? "-"),
      opened: this.createButtonElement(options.openedIcon ?? "+"),
    };

    const templates = this.createTemplates();
    this.closedFolderTemplate = templates.closedFolderTemplate;
    this.groupUlTemplate = templates.groupUlTemplate;
    this.nodeTemplate = templates.nodeTemplate;
    this.openedFolderTemplate = templates.openedFolderTemplate;
    this.rootUlTemplate = templates.rootUlTemplate;
  }

  public render(fromNode: Node | null): void {
    if (fromNode?.parent) {
      this.renderFromNode(fromNode);
    } else {
      this.renderFromRoot();
    }
  }

  /* Render the children of a rendered folder. Returns the new <ul>, or
   * null when the folder is not rendered or has no children.
   */
  public renderChildren(node: Node): HTMLUListElement | null {
    return node.element && node.hasChildren()
      ? this.createDomElements(
          node.element,
          node.children,
          false,
          node.getLevel() + 1,
        )
      : null;
  }

  public renderFromNode(node: Node): void {
    if (!node.element) {
      return;
    }

    const currentLi = node.element;
    const newLi = this.createLi(node, node.getLevel());
    currentLi.replaceWith(newLi);

    if (this.mustRenderChildren(node)) {
      this.createDomElements(newLi, node.children, false, node.getLevel() + 1);
    }
  }

  public renderFromRoot(): void {
    this.htmlElement.textContent = "";

    const tree = this.tree.getTree();

    if (tree) {
      this.createDomElements(this.htmlElement, tree.children, true, 1);
    }
  }

  /* Change dragAndDrop after construction. The rendered lists and the
   * templates for new lists get or lose the dnd class.
   */
  public setDragAndDrop(dragAndDrop: boolean): void {
    this.dragAndDrop = dragAndDrop;
    this.updateTemplates();

    for (const ul of this.htmlElement.querySelectorAll(
      `ul.${this.classNames.common}`,
    )) {
      ul.classList.toggle(this.classNames.dnd, dragAndDrop);
    }
  }

  /* Change multiSelect after construction. Only the templates are updated;
   * the tree must be rendered again.
   */
  public setMultiSelect(multiSelect: boolean): void {
    this.multiSelect = multiSelect;
    this.updateTemplates();
  }

  /* Change tabIndex after construction. The rendered nodes and the
   * templates for new nodes get the new tabindex. The tab stop is updated by
   * TreeElement.updateTabStop.
   */
  public setTabIndex(tabIndex: number | undefined): void {
    this.tabIndex = tabIndex;
    this.updateTemplates();

    for (const li of this.htmlElement.querySelectorAll("li[role=treeitem]")) {
      if (tabIndex === undefined) {
        li.removeAttribute("tabindex");
      } else if (
        !this.multiSelect &&
        li.getAttribute("aria-selected") === "true"
      ) {
        li.setAttribute("tabindex", String(tabIndex));
      } else {
        li.setAttribute("tabindex", "-1");
      }
    }
  }

  private attachNodeData(node: Node, li: HTMLElement): void {
    node.element = li;
    this.tree.setNodeElement(li, node);
  }

  /* Returns the template of a toggler icon; it is cloned for every folder.
   * A string is parsed as html and becomes a fragment, so it can hold
   * entities, text and elements.
   */
  private createButtonElement(value: IconElement): globalThis.Node | undefined {
    if (typeof value === "string") {
      const template = document.createElement("template");
      // eslint-disable-next-line no-unsanitized/property -- icon options are documented to accept html
      template.innerHTML = value;

      return template.content;
    }
    return value.nodeType ? value : undefined;
  }

  private createDomElements(
    element: Element,
    children: Node[],
    isRootNode: boolean,
    level: number,
  ): HTMLUListElement {
    const template = isRootNode ? this.rootUlTemplate : this.groupUlTemplate;
    const ul = template.cloneNode() as HTMLUListElement;
    element.append(ul);

    for (const child of children) {
      const li = this.createLi(child, level);
      ul.append(li);

      if (this.mustRenderChildren(child)) {
        this.createDomElements(li, child.children, false, level + 1);
      }
    }

    return ul;
  }

  private createFolderLi(
    node: Node,
    level: number,
    isSelected: boolean,
  ): HTMLLIElement {
    const template = node.is_open
      ? this.openedFolderTemplate
      : this.closedFolderTemplate;
    const li = template.cloneNode(true) as HTMLLIElement;

    if (isSelected) {
      li.classList.add(this.classNames.selected);
    }

    // li > div > [toggler], title span, [toggler]
    const div = li.firstChild as HTMLDivElement;
    const titleSpan = div.childNodes[
      this.options.buttonLeft ? 1 : 0
    ] as HTMLSpanElement;

    this.fillNode(li, titleSpan, node.name, isSelected, level);

    if (node.is_loading) {
      li.classList.add(this.classNames.loading);
      li.setAttribute("aria-busy", "true");
    }

    return li;
  }

  /* Template for a folder <li>:
   *   li > div > [toggler], title span, [toggler]
   * The toggler icon and the aria-expanded attribute depend on the open
   * state, so there is a template for each.
   */
  private createFolderTemplate(isOpen: boolean): HTMLLIElement {
    const li = this.createLiTemplate(
      `${this.classNames.common} ${this.classNames.folder}`,
    );
    setFolderLiOpenState(li, isOpen, this.classNames);

    const div = li.firstChild as HTMLDivElement;

    // The toggler is hidden from screen readers: the icon is decoration, and
    // aria-expanded on the treeitem has the open state.
    const toggler = document.createElement("span");
    toggler.className = this.getButtonClasses();
    toggler.setAttribute("aria-hidden", "true");
    setTogglerOpenState(toggler, isOpen, this.classNames, this.icons);

    if (this.options.buttonLeft) {
      div.append(toggler);
    }

    // title span
    div.append(this.createTitleSpanTemplate(true));

    if (!this.options.buttonLeft) {
      div.append(toggler);
    }

    return li;
  }

  /* Create the <li> element
   * Attach it to node.element.
   * Call onCreateLi
   */
  private createLi(node: Node, level: number): HTMLLIElement {
    const isSelected = this.tree.isNodeSelected(node);

    const mustShowFolder =
      node.isFolder() || (node.isEmptyFolder && this.options.showEmptyFolder);

    const li = mustShowFolder
      ? this.createFolderLi(node, level, isSelected)
      : this.createNodeLi(node, level, isSelected);

    this.attachNodeData(node, li);

    if (this.options.onCreateLi) {
      this.options.onCreateLi(node, li, isSelected);
    }

    return li;
  }

  /*
  Create the outer part of a <li> template: li > div
  The li is the treeitem, so the ul of its children is inside the treeitem.
  */
  private createLiTemplate(liClasses: string): HTMLLIElement {
    const li = document.createElement("li");
    li.className = liClasses;
    li.setAttribute("role", "treeitem");

    // Only a multiselect tree marks the nodes that are not selected
    if (this.multiSelect) {
      li.setAttribute("aria-selected", "false");
    }

    // Every node is focusable, but only the tab stop is in the tab order
    if (this.tabIndex !== undefined) {
      li.setAttribute("tabindex", "-1");
    }

    const div = document.createElement("div");
    div.className = `${this.classNames.element} ${this.classNames.common}`;
    div.setAttribute("role", "none");

    li.append(div);

    return li;
  }

  private createNodeLi(
    node: Node,
    level: number,
    isSelected: boolean,
  ): HTMLLIElement {
    const li = this.nodeTemplate.cloneNode(true) as HTMLLIElement;

    if (isSelected) {
      li.classList.add(this.classNames.selected);
    }

    // li > div > title span
    const div = li.firstChild as HTMLDivElement;
    const titleSpan = div.firstChild as HTMLSpanElement;

    this.fillNode(li, titleSpan, node.name, isSelected, level);

    return li;
  }

  /*
  Template for a <li> without children: li > div > title span
  */
  private createNodeTemplate(): HTMLLIElement {
    const li = this.createLiTemplate(this.classNames.common);
    const div = li.firstChild as HTMLDivElement;

    div.append(this.createTitleSpanTemplate(false));

    return li;
  }

  private createTemplates() {
    return {
      closedFolderTemplate: this.createFolderTemplate(false),
      groupUlTemplate: this.createUlTemplate(false),
      nodeTemplate: this.createNodeTemplate(),
      openedFolderTemplate: this.createFolderTemplate(true),
      rootUlTemplate: this.createUlTemplate(true),
    };
  }

  private createTitleSpanTemplate(isFolder: boolean): HTMLSpanElement {
    const titleSpan = document.createElement("span");

    let classes = `${this.classNames.title} ${this.classNames.common}`;

    if (isFolder) {
      classes += ` ${this.classNames.titleFolder}`;
    }

    classes += ` ${this.options.buttonLeft ? this.classNames.titleButtonLeft : this.classNames.titleButtonRight}`;

    titleSpan.className = classes;

    return titleSpan;
  }

  private createUlTemplate(isRootNode: boolean): HTMLUListElement {
    let classString;
    let role;

    if (isRootNode) {
      classString = this.classNames.tree;
      role = "tree";

      if (this.options.rtl) {
        classString += ` ${this.classNames.rtl}`;
      }
    } else {
      classString = "";
      role = "group";
    }

    if (this.dragAndDrop) {
      classString += ` ${this.classNames.dnd}`;
    }

    const ul = document.createElement("ul");
    ul.className = `${this.classNames.common} ${classString}`;

    ul.setAttribute("role", role);

    if (isRootNode) {
      if (this.options.ariaLabel !== undefined) {
        ul.setAttribute("aria-label", this.options.ariaLabel);
      }

      if (this.options.ariaLabelledBy !== undefined) {
        ul.setAttribute("aria-labelledby", this.options.ariaLabelledBy);
      }

      if (this.multiSelect) {
        ul.setAttribute("aria-multiselectable", "true");
      }
    }

    return ul;
  }

  /*
  Set the parts of a cloned li and title span that differ per node
  */
  private fillNode(
    li: HTMLLIElement,
    titleSpan: HTMLSpanElement,
    nodeName: string,
    isSelected: boolean,
    level: number,
  ): void {
    li.setAttribute("aria-level", String(level));

    if (isSelected) {
      li.setAttribute("aria-selected", "true");

      const tabIndex = this.tabIndex;

      // With multiSelect the tab stop is the active node, see updateTabStop
      if (tabIndex !== undefined && !this.multiSelect) {
        li.setAttribute("tabindex", String(tabIndex));
      }
    }

    if (this.options.autoEscape) {
      titleSpan.textContent = nodeName;
    } else {
      // eslint-disable-next-line no-unsanitized/property -- the user opted out of escaping with autoEscape: false
      titleSpan.innerHTML = nodeName;
    }

    // The treeitem is named by its title, without the html when autoEscape
    // is false. Otherwise the name would contain everything in the row.
    li.setAttribute("aria-label", titleSpan.textContent);
  }

  private getButtonClasses(): string {
    const classes = [this.classNames.toggler, this.classNames.common];

    if (this.options.buttonLeft) {
      classes.push(this.classNames.togglerLeft);
    } else {
      classes.push(this.classNames.togglerRight);
    }

    return classes.join(" ");
  }

  /*
  The children of a closed folder are rendered when it is opened
  */
  private mustRenderChildren(node: Node): boolean {
    return node.hasChildren() && node.is_open === true;
  }

  private updateTemplates(): void {
    const templates = this.createTemplates();
    this.closedFolderTemplate = templates.closedFolderTemplate;
    this.groupUlTemplate = templates.groupUlTemplate;
    this.nodeTemplate = templates.nodeTemplate;
    this.openedFolderTemplate = templates.openedFolderTemplate;
    this.rootUlTemplate = templates.rootUlTemplate;
  }
}
