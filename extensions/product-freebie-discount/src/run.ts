import type {
  RunInput,
  FunctionRunResult,
  Discount,
} from "../generated/api";
import { DiscountApplicationStrategy } from "../generated/api";

const EMPTY_DISCOUNT: FunctionRunResult = {
  discountApplicationStrategy: DiscountApplicationStrategy.All, // Allow combining with all discount types
  discounts: [],
};

type Configuration = {
  maxStackedDiscount?: number; // e.g., 95 = max 95% total discount
  allowVoucherStacking?: boolean; // Whether to stack with discount codes
};

export function run(input: RunInput): FunctionRunResult {
  if (input.cart.lines.length === 0) {
    return EMPTY_DISCOUNT;
  }
  
  const allApplicableDiscounts: Discount[] = [];

  input.cart.lines.forEach((line, lineIndex) => {
    const isGift = line.attribute?.value === "true";
    const hasGiftAttribute = !!line.attribute;
    
    if (isGift) {
      if (line.merchandise) {
        const freebieDiscount: Discount = {
          message: "Free Gift",
          value: {
            percentage: {
              value: 100, 
            },
          },
          targets: [
            {
              cartLine: {
                id: line.id,
              },
            },
          ],
        };
        
        allApplicableDiscounts.push(freebieDiscount);
        return;
      } else {
      }
    }

    try {
      if (
        line.merchandise?.__typename === "ProductVariant" &&
        line.merchandise.product?.metafield 
      ) {
        const productMetafield = line.merchandise.product.metafield;
        const metafieldValue = productMetafield.value;
        
        if (typeof metafieldValue === 'string') {
          const quantity = line.quantity;
          let volumeDiscountValue = 0;
          
          if (metafieldValue.includes("2B")) {
            let splitedMetafield = metafieldValue.split("_");
            splitedMetafield = splitedMetafield.slice(1);
            
            splitedMetafield.forEach((item, index) => { 
              if (typeof item === 'string') { 
                const splitItem = item.split("/");
                if (splitItem.length === 2 && typeof splitItem[0] === 'string' && typeof splitItem[1] === 'string') {
                  const rangeParts = splitItem[0].split("-");
                  const discountString = splitItem[1].split("%")[0];

                  if (rangeParts.length === 2) {
                    const start = parseInt(rangeParts[0], 10);
                    const end = parseInt(rangeParts[1], 10);
                    const discount = parseFloat(discountString);

                    if (!isNaN(start) && !isNaN(discount)) { 
                      const isLastTier = index === splitedMetafield.length - 1;
                      let tierMatches = false;

                      if (isLastTier) {
                        if (quantity >= start) {
                          tierMatches = true;
                        }
                      } else {
                        if (!isNaN(end) && quantity >= start && quantity <= end) {
                          tierMatches = true;
                        }
                      }

                      if (tierMatches) {
                        volumeDiscountValue = discount;
                      }
                    }
                  }
                }
              }
            });
          } else {
            console.log(`No "2B" marker found in metafield: ${metafieldValue}`);
          }

          if (volumeDiscountValue > 0) {
            const volumeDiscount: Discount = {

              message: `${volumeDiscountValue}% off`,
              value: {
                percentage: {
                  value: volumeDiscountValue,
                },
              },
              targets: [
                {
                  cartLine: {
                    id: line.id,
                  },
                },
              ],
            };
            
            allApplicableDiscounts.push(volumeDiscount);
            
          } else {
            console.log(` No volume discount applied to line ${line.id} (quantity: ${quantity})`);
          }
        } else if (metafieldValue != null) {
          console.warn(
            `Line ${line.id}: Metafield value is not a string. Type: ${productMetafield.type}, Value:`,
            metafieldValue
          );
        }
      } else {
        if (line.merchandise?.__typename !== "ProductVariant") {
          console.log(`Line is not a ProductVariant (is: ${line.merchandise?.__typename})`);
        } else {
          console.log(`ProductVariant has no volume discount metafield configured`);
        }
      }
    } catch (e) {
      console.error(`Error processing volume discount for line ${line.id}:`, e instanceof Error ? e.message : e);
    }
  });
  
  if (allApplicableDiscounts.length === 0) {
    return EMPTY_DISCOUNT;
  }

  allApplicableDiscounts.forEach((discount, index) => {
    console.log(`Discount ${index + 1}:`, {
      message: discount.message,
      value: discount.value,
      targets: discount.targets.length
    });
  });

  return {
    discountApplicationStrategy: DiscountApplicationStrategy.All,
    discounts: allApplicableDiscounts,
  };
}