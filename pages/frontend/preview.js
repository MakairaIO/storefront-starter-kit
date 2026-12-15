import { Component } from 'react'
import {
  FooterWithProps,
  LandingPage,
  ListingPage,
  DetailPage,
  BundlePage,
  HeaderWithProps,
} from '../../frontend'
import { BaseLayout, PreviewEditTooltip } from '../../patterns'
import {
  GlobalDataProvider,
  ConfigurationProvider,
  TranslationProvider,
  AbTestingProvider,
  fetchMenuData,
  resolvePageContentSnippets,
} from '../../utils'
import Head from 'next/head'
import { ShopProvider } from '@makaira/storefront-react'
import { StorefrontShopAdapterLocal } from '@makaira/storefront-shop-adapter-local'

const pageComponents = {
  page: LandingPage,
  bundle: BundlePage,
  category: ListingPage,
  manufacturer: ListingPage,
  'makaira-productgroup': DetailPage,
}

const MAKAIRA_PAGE_EDITOR_VERSION = '1.0'

const isAllowedPreviewOrigin = (origin) => {
  if (origin === process.env.NEXT_PUBLIC_MAKAIRA_API_URL) return true

  try {
    const { hostname } = new URL(origin)
    return hostname === 'localhost' || hostname === '127.0.0.1'
  } catch {
    return false
  }
}

// Features of the page editor preview this storefront supports in addition to
// the base protocol of MAKAIRA_PAGE_EDITOR_VERSION.
// - element-click: a click on a content element opens its edit form in the editor
const MAKAIRA_PAGE_EDITOR_CAPABILITIES = ['element-click']

// Mouse movement in px between press and release from which on a click counts as a drag
const DRAG_THRESHOLD = 5

function NoIndexMeta() {
  return (
    <Head>
      <title>Makaira Content Editor - Preview</title>
      <meta name="robots" content="noindex" />
    </Head>
  )
}

const shopClient = new StorefrontShopAdapterLocal()

/**
 * Preview-Page that is only used for the makaira backend content editor preview.
 * Won't request the makaira page API before load. Page data arrives via
 * postMessage from the makaira backend; content-snippet placeholders are then
 * resolved via /enterprise/snippets.
 */
export default class Index extends Component {
  constructor(props) {
    super(props)

    this.state = {
      pageData: {
        type: 'loading',
      },
      isPreview: true,
      selectedElement: '',
      // The editor is known, so clicks on elements can be sent to it
      canEditElements: false,
      // Element names from the editor (by element id), shown in the edit tooltip
      elementNames: {},
      // Hint of the edit tooltip in the editor's language, sent by the editor
      editHint: '',
    }
  }

  static async getInitialProps() {
    try {
      const menuData = await fetchMenuData()
      return { menuData }
    } catch (error) {
      console.error(error)
      return {}
    }
  }

  componentDidMount() {
    window.addEventListener('message', this.updateStateForPreview)
    // Capture phase, so we see the click before components (e.g. links) handle it
    document.addEventListener('click', this.handleElementClick, true)
    document.addEventListener('pointerdown', this.rememberPointerStart, true)
  }

  componentWillUnmount() {
    window.removeEventListener('message', this.updateStateForPreview)
    document.removeEventListener('pointerdown', this.rememberPointerStart, true)
    document.removeEventListener('click', this.handleElementClick, true)
  }

  rememberPointerStart = (event) => {
    this.pointerStart = { x: event.clientX, y: event.clientY }
  }

  /**
   * The browser also fires a click at the end of a drag, e.g. when swiping a slider.
   * Clicks by keyboard have no pointer position (detail is 0) and are never a drag.
   */
  isDrag = (event) => {
    if (!this.pointerStart || event.detail === 0) return false

    const { x, y } = this.pointerStart

    return Math.hypot(event.clientX - x, event.clientY - y) > DRAG_THRESHOLD
  }

  /**
   * Tells the makaira backend which content element was clicked, so it can
   * open the edit form of that element.
   *
   * Links inside the element are blocked to keep the preview page, other
   * interactive parts (buttons, sliders) keep working.
   *
   * @param event
   */
  handleElementClick = (event) => {
    const element = event.target.closest?.('.preview-editable')
    if (!element?.id || !this.editorOrigin) return

    if (event.target.closest('a')) {
      event.preventDefault()
    }

    if (this.isDrag(event)) return

    window.parent.postMessage(
      {
        source: 'makaira-bridge',
        action: 'element-clicked',
        elementId: element.id,
      },
      this.editorOrigin
    )
  }

  /**
   * Communication with the makaira backend via the postMessage-API.
   * This function handles the message event and will answer
   * the requests or update the pageData.
   *
   * Checks also if the sender is allowed to communicate with the storefront.
   *
   * @param event
   */
  updateStateForPreview = async (event) => {
    const { source, payload, action } = event.data

    // Accept the Makaira backend and local admin UI (localhost preview iframe).
    if (!isAllowedPreviewOrigin(event.origin)) return

    // // Check if it is also send by the makaira backend
    if (source !== 'makaira-bridge') return

    // The makaira backend wants to know which version of the page editor preview
    // this storefront supports. We answer here with the set current version.
    if (action === 'reportVersion') {
      // Remember the editor, element clicks are only sent back to it
      this.editorOrigin = event.origin
      this.setState({ canEditElements: true })

      event.source.postMessage(
        {
          source: 'makaira-bridge',
          action: 'responseVersion',
          version: MAKAIRA_PAGE_EDITOR_VERSION,
          capabilities: MAKAIRA_PAGE_EDITOR_CAPABILITIES,
        },
        event.origin
      )
      return
      // Update the GlobalDataProvider when we receive new page data from the makaira backend.
    }
    if (action === 'update') {
      const pageData = payload.data
      const { language } = pageData

      try {
        await resolvePageContentSnippets(pageData, { language })
      } catch (error) {
        console.error(error)
      }

      this.setState({
        pageData,
        isPreview: true,
        elementNames: payload.elementNames ?? {},
        editHint: payload.editHint ?? '',
      })
      return
    }

    if (action === 'selected-element') {
      this.setState({ selectedElement: payload })
    }
  }

  render() {
    const { pageData, canEditElements, elementNames, editHint } = this.state
    const { type, language } = pageData

    if (type === 'loading') {
      return <NoIndexMeta />
    }

    const PageComponent = pageComponents[type]

    // We expect in the structure of the store, that params is already an object,
    // so we need to provide it here to the GlobalDataProvider.
    return (
      <ShopProvider client={shopClient}>
        <GlobalDataProvider
          {...this.state}
          params={{}}
          menuData={this.props.menuData}
        >
          <ConfigurationProvider
            assetUrl={process.env.NEXT_PUBLIC_MAKAIRA_ASSET_URL}
          >
            <TranslationProvider language={language}>
              <AbTestingProvider>
                <BaseLayout>
                  <NoIndexMeta />
                  <HeaderWithProps />

                  <PageComponent />

                  <FooterWithProps />

                  {canEditElements && (
                    <PreviewEditTooltip
                      elementNames={elementNames}
                      hint={editHint}
                    />
                  )}
                </BaseLayout>
              </AbTestingProvider>
            </TranslationProvider>
          </ConfigurationProvider>
        </GlobalDataProvider>
      </ShopProvider>
    )
  }
}
