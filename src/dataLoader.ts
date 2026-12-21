import type { ClassNames } from "./classNames";
import type { LoadData, TriggerEvent } from "./methodTypes";
import type { Node, NodeData } from "./node";
import type { TreeElementOptions } from "./options";
import type RequestUrl from "./requestUrl";

// The options the loader reads: TreeElement passes its options object.
export type DataLoaderOptions = Pick<TreeElementOptions, "dataFilter">;

// What the loader calls on the tree. TreeElement passes itself.
export interface DataLoaderTree {
  loadData: LoadData;
  triggerEvent: TriggerEvent;
}

export default class DataLoader {
  private abortController: AbortController;
  private classNames: ClassNames;
  private options: DataLoaderOptions;
  private tree: DataLoaderTree;
  private treeElement: HTMLElement;

  constructor(
    tree: DataLoaderTree,
    treeElement: HTMLElement,
    classNames: ClassNames,
    options: DataLoaderOptions,
  ) {
    this.abortController = new AbortController();
    this.classNames = classNames;
    this.options = options;
    this.tree = tree;
    this.treeElement = treeElement;
  }

  public deinit(): void {
    this.abortController.abort();
  }

  public async loadFromUrl(url: RequestUrl, node?: Node): Promise<void> {
    const element = node?.element ?? this.treeElement;
    element.classList.add(this.classNames.loading);

    // Tell screen readers that the children of the folder are loading
    if (node) {
      element.setAttribute("aria-busy", "true");
    }

    this.tree.triggerEvent("tree.loading_data", {
      element,
      node,
    });

    const stopLoading = (): void => {
      element.classList.remove(this.classNames.loading);
      if (node) {
        element.removeAttribute("aria-busy");
      }
      this.tree.triggerEvent("tree.loaded_data", {
        element,
        node,
      });
    };

    const handleResponse = async (response: Response): Promise<void> => {
      if (response.ok) {
        const data = (await response.json()) as NodeData[];

        stopLoading();
        const { dataFilter } = this.options;

        this.tree.loadData(dataFilter ? dataFilter(data) : data, node);
      } else {
        stopLoading();

        this.tree.triggerEvent("tree.load_failed", { response });
      }
    };

    const signal = this.abortController.signal;
    url.setSearchParam("_", String(Date.now()));

    // Accept, not Content-Type: the request has no body. A cross-origin request
    // with only an Accept header also needs no CORS preflight.
    return fetch(url.value(), {
      headers: { Accept: "application/json" },
      signal,
    })
      .then(handleResponse)
      .catch((error: unknown) => {
        if (this.abortController.signal.aborted) {
          // The request was aborted by deinit.
          return;
        }

        stopLoading();
        this.tree.triggerEvent("tree.load_failed", { error });
      });
  }
}
